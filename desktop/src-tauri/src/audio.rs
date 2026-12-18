//! Reliable native notification & ringtone audio playback.
//!
//! Synthesizes clean 44.1 kHz 16-bit mono PCM WAV cues once into `app_config_dir()/sounds/`
//! and plays them via host audio utilities (`pw-play`, `paplay`, `aplay`, `canberra-gtk-play`)
//! with sanitized environment variables so audio works inside `.AppImage` builds on
//! PipeWire, PulseAudio, Wayland, and X11 without relying on WebKitGTK `<audio>`.

use crate::host_cmd::{find_host_binary, sanitize_std_cmd};
use crate::protocol::now_ms;
use crate::state::state;
use serde::{Deserialize, Serialize};
use std::f32::consts::TAU;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicI64, Ordering};
use tauri::{AppHandle, Manager};

const SAMPLE_RATE: u32 = 44_100;
const SMS_DEDUP_WINDOW_MS: i64 = 2_500;

static LAST_SMS_SOUND_AT: AtomicI64 = AtomicI64::new(0);

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioPreferences {
    pub enabled: bool,
    pub volume: u8,
    pub call_ringtone: bool,
    pub sms_sound: bool,
    pub app_sound: bool,
}

impl Default for AudioPreferences {
    fn default() -> Self {
        Self {
            enabled: true,
            volume: 75,
            call_ringtone: true,
            sms_sound: true,
            app_sound: true,
        }
    }
}

const SMS_PACKAGES: &[&str] = &[
    "com.google.android.apps.messaging",
    "com.android.mms",
    "com.android.messaging",
    "com.samsung.android.messaging",
    "com.miui.mms",
    "com.oneplus.mms",
    "com.oppo.mms",
    "com.coloros.mms",
    "com.huawei.message",
    "com.sonyericsson.conversations",
    "com.motorola.messaging",
    "com.asus.message",
    "com.htc.sense.mms",
    "com.lge.message",
    "com.textra",
    "xyz.klinker.messenger",
    "com.simplemobiletools.smsmessenger",
    "org.fossify.messages",
    "com.jb.gosms",
    "com.handcent.nextsms",
    "com.moez.QKSMS",
];

pub fn is_sms_package(package_name: &str) -> bool {
    SMS_PACKAGES.contains(&package_name)
}

#[derive(Debug, Clone, Copy)]
pub enum SoundCue {
    Sms,
    App,
    Call,
}

impl SoundCue {
    fn file_name(self) -> &'static str {
        match self {
            Self::Sms => "seam-sms.wav",
            Self::App => "seam-app.wav",
            Self::Call => "seam-call.wav",
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "sms" => Some(Self::Sms),
            "app" | "notification" | "file" => Some(Self::App),
            "call" | "ringtone" => Some(Self::Call),
            _ => None,
        }
    }
}

struct ToneNote {
    start_sec: f32,
    dur_sec: f32,
    freq_hz: f32,
    amp: f32,
    harmonic2: f32,
}

fn render_wav(notes: &[ToneNote], total_sec: f32) -> Vec<u8> {
    let num_samples = (total_sec * SAMPLE_RATE as f32).ceil() as usize;
    let mut pcm = vec![0i16; num_samples];

    for (i, sample_out) in pcm.iter_mut().enumerate() {
        let t = i as f32 / SAMPLE_RATE as f32;
        let mut acc = 0.0f32;
        for note in notes {
            if t < note.start_sec || t > note.start_sec + note.dur_sec {
                continue;
            }
            let local_t = t - note.start_sec;
            let attack = (local_t / 0.012).min(1.0);
            let decay = (-local_t / (note.dur_sec * 0.36)).exp();
            let env = attack * decay;
            let fundamental = (TAU * note.freq_hz * local_t).sin();
            let overtone = (TAU * (note.freq_hz * 2.0) * local_t).sin() * note.harmonic2;
            acc += (fundamental + overtone) * note.amp * env;
        }
        let clamped = acc.clamp(-0.92, 0.92);
        *sample_out = (clamped * i16::MAX as f32) as i16;
    }

    let data_bytes = (pcm.len() * 2) as u32;
    let mut wav = Vec::with_capacity(44 + data_bytes as usize);
    wav.extend_from_slice(b"RIFF");
    wav.extend_from_slice(&(36 + data_bytes).to_le_bytes());
    wav.extend_from_slice(b"WAVE");
    wav.extend_from_slice(b"fmt ");
    wav.extend_from_slice(&16u32.to_le_bytes()); // PCM
    wav.extend_from_slice(&1u16.to_le_bytes()); // Mono
    wav.extend_from_slice(&1u16.to_le_bytes());
    wav.extend_from_slice(&SAMPLE_RATE.to_le_bytes());
    wav.extend_from_slice(&(SAMPLE_RATE * 2).to_le_bytes());
    wav.extend_from_slice(&2u16.to_le_bytes());
    wav.extend_from_slice(&16u16.to_le_bytes());
    wav.extend_from_slice(b"data");
    wav.extend_from_slice(&data_bytes.to_le_bytes());
    for s in pcm {
        wav.extend_from_slice(&s.to_le_bytes());
    }
    wav
}

fn ensure_cue_wav(app: &AppHandle, cue: SoundCue) -> Option<PathBuf> {
    let base = app.path().app_config_dir().ok()?.join("sounds");
    let _ = std::fs::create_dir_all(&base);
    let path = base.join(cue.file_name());
    if path.is_file() {
        return Some(path);
    }
    let wav = match cue {
        // Crisp ascending C6 -> G6 chime
        SoundCue::Sms => render_wav(
            &[
                ToneNote { start_sec: 0.00, dur_sec: 0.24, freq_hz: 1046.50, amp: 0.34, harmonic2: 0.22 },
                ToneNote { start_sec: 0.11, dur_sec: 0.32, freq_hz: 1567.98, amp: 0.38, harmonic2: 0.25 },
            ],
            0.46,
        ),
        // Warm E5 -> A5 double-tap
        SoundCue::App => render_wav(
            &[
                ToneNote { start_sec: 0.00, dur_sec: 0.20, freq_hz: 659.25, amp: 0.32, harmonic2: 0.14 },
                ToneNote { start_sec: 0.10, dur_sec: 0.26, freq_hz: 880.00, amp: 0.36, harmonic2: 0.16 },
            ],
            0.40,
        ),
        // Gentle melodic call ringtone phrase
        SoundCue::Call => render_wav(
            &[
                ToneNote { start_sec: 0.00, dur_sec: 0.30, freq_hz: 587.33, amp: 0.32, harmonic2: 0.16 },
                ToneNote { start_sec: 0.18, dur_sec: 0.30, freq_hz: 739.99, amp: 0.32, harmonic2: 0.16 },
                ToneNote { start_sec: 0.36, dur_sec: 0.36, freq_hz: 880.00, amp: 0.36, harmonic2: 0.18 },
                ToneNote { start_sec: 0.60, dur_sec: 0.50, freq_hz: 1174.66, amp: 0.34, harmonic2: 0.14 },
            ],
            1.15,
        ),
    };
    if std::fs::write(&path, wav).is_ok() {
        Some(path)
    } else {
        None
    }
}

#[cfg(target_os = "linux")]
fn spawn_linux_player(wav_path: &Path, volume_pct: u8) -> bool {
    let vol_norm = (volume_pct.min(100) as f32) / 100.0;
    if let Some(pw) = find_host_binary("pw-play", &[]) {
        let mut cmd = std::process::Command::new(pw);
        cmd.arg("--volume")
            .arg(format!("{:.2}", vol_norm))
            .arg(wav_path)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        sanitize_std_cmd(&mut cmd);
        if cmd.spawn().is_ok() {
            return true;
        }
    }

    if let Some(pa) = find_host_binary("paplay", &[]) {
        let pa_vol = ((vol_norm * 65536.0).round() as u32).min(65536);
        let mut cmd = std::process::Command::new(pa);
        cmd.arg("--volume")
            .arg(pa_vol.to_string())
            .arg(wav_path)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        sanitize_std_cmd(&mut cmd);
        if cmd.spawn().is_ok() {
            return true;
        }
    }

    if let Some(canberra) = find_host_binary("canberra-gtk-play", &[]) {
        let mut cmd = std::process::Command::new(canberra);
        cmd.arg("-f")
            .arg(wav_path)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        sanitize_std_cmd(&mut cmd);
        if cmd.spawn().is_ok() {
            return true;
        }
    }

    if let Some(aplay) = find_host_binary("aplay", &[]) {
        let mut cmd = std::process::Command::new(aplay);
        cmd.arg("-q")
            .arg(wav_path)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        sanitize_std_cmd(&mut cmd);
        if cmd.spawn().is_ok() {
            return true;
        }
    }

    false
}

/// Plays a sound cue asynchronously if volume > 0.
pub fn play_cue(app: &AppHandle, cue: SoundCue, volume_pct: u8) {
    if volume_pct == 0 {
        return;
    }
    let Some(wav_path) = ensure_cue_wav(app, cue) else {
        return;
    };
    #[cfg(target_os = "linux")]
    {
        std::thread::spawn(move || {
            let _ = spawn_linux_player(&wav_path, volume_pct);
        });
    }
    #[cfg(not(target_os = "linux"))]
    let _ = wav_path;
}

pub fn play_for_notification(app: &AppHandle, package_name: &str) {
    let prefs = state(app).audio_prefs.read().clone();
    if !prefs.enabled || prefs.volume == 0 {
        return;
    }
    if is_sms_package(package_name) {
        if !prefs.sms_sound {
            return;
        }
        let now = now_ms();
        let prev = LAST_SMS_SOUND_AT.load(Ordering::Relaxed);
        if now - prev < SMS_DEDUP_WINDOW_MS {
            return;
        }
        LAST_SMS_SOUND_AT.store(now, Ordering::Relaxed);
        play_cue(app, SoundCue::Sms, prefs.volume);
    } else if prefs.app_sound {
        play_cue(app, SoundCue::App, prefs.volume);
    }
}

pub fn play_for_sms(app: &AppHandle) {
    let prefs = state(app).audio_prefs.read().clone();
    if !prefs.enabled || !prefs.sms_sound || prefs.volume == 0 {
        return;
    }
    let now = now_ms();
    let prev = LAST_SMS_SOUND_AT.load(Ordering::Relaxed);
    if now - prev < SMS_DEDUP_WINDOW_MS {
        return;
    }
    LAST_SMS_SOUND_AT.store(now, Ordering::Relaxed);
    play_cue(app, SoundCue::Sms, prefs.volume);
}

pub fn play_for_file(app: &AppHandle) {
    let prefs = state(app).audio_prefs.read().clone();
    if !prefs.enabled || !prefs.app_sound || prefs.volume == 0 {
        return;
    }
    play_cue(app, SoundCue::App, prefs.volume);
}
