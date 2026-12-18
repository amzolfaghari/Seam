import { api, inTauri } from "./ipc";
import type { SoundPreferences } from "./types";

export const isLinuxNativeAudio = (): boolean =>
  typeof navigator !== "undefined" && /Linux/i.test(navigator.userAgent) && inTauri();

export const DEFAULT_SOUND_PREFS: SoundPreferences = {
  enabled: true,
  volume: 75,
  callRingtone: true,
  smsSound: true,
  appSound: true,
};

const SMS_PACKAGES = new Set([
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
]);

const SMS_DEDUP_WINDOW_MS = 2500;
const RINGTONE_INTERVAL_MS = 3200;

let sharedCtx: AudioContext | null = null;
let unlockBound = false;
let lastSmsSoundAt = 0;

let ringtoneTimerId: number | null = null;
let ringtoneVolume = 75;
let activeRingtoneStoppers: Array<() => void> = [];

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx || sharedCtx.state === "closed") {
    try {
      sharedCtx = new Ctor();
    } catch {
      return null;
    }
  }
  return sharedCtx;
}

function ensureResumed(ctx: AudioContext): Promise<boolean> {
  if (ctx.state === "running") return Promise.resolve(true);
  if (ctx.state === "suspended") {
    return ctx
      .resume()
      .then(() => ctx.state === "running")
      .catch(() => false);
  }
  return Promise.resolve(false);
}

/**
 * Registers one-time interaction listeners so WebKitGTK / Chromium unlocks the
 * AudioContext gracefully on first user interaction.
 */
export function initSoundEngineUnlock(): void {
  if (typeof window === "undefined" || unlockBound) return;
  unlockBound = true;

  const unlock = () => {
    const ctx = getAudioContext();
    if (!ctx) return;
    void ensureResumed(ctx).then((ok) => {
      if (ok) {
        window.removeEventListener("pointerdown", unlock);
        window.removeEventListener("keydown", unlock);
      }
    });
  };

  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock, { passive: true });
}

function clampGain(volumePct: number): number {
  const norm = Math.max(0, Math.min(100, Number.isFinite(volumePct) ? volumePct : 75)) / 100;
  // Slightly curved loudness feel without clipping
  return norm * norm * 0.45;
}

function scheduleTone(
  ctx: AudioContext,
  opts: {
    freq: number;
    type: OscillatorType;
    startOffset: number;
    attackSec: number;
    decaySec: number;
    peakGain: number;
    lowPassHz?: number;
    trackForRingtone?: boolean;
  },
): void {
  const now = ctx.currentTime;
  const t0 = now + opts.startOffset;
  const tAttack = t0 + Math.max(0.004, opts.attackSec);
  const tEnd = tAttack + Math.max(0.04, opts.decaySec);

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = opts.type;
  osc.frequency.setValueAtTime(opts.freq, t0);

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(Math.max(0.0002, opts.peakGain), tAttack);
  gain.gain.exponentialRampToValueAtTime(0.0001, tEnd);

  if (opts.lowPassHz) {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(opts.lowPassHz, t0);
    osc.connect(filter);
    filter.connect(gain);
  } else {
    osc.connect(gain);
  }
  gain.connect(ctx.destination);

  let stopped = false;
  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    try {
      const stopNow = ctx.currentTime;
      gain.gain.cancelScheduledValues(stopNow);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), stopNow);
      gain.gain.exponentialRampToValueAtTime(0.0001, stopNow + 0.035);
      osc.stop(stopNow + 0.045);
    } catch {
      // Ignore already-stopped nodes
    }
  };

  if (opts.trackForRingtone) {
    activeRingtoneStoppers.push(cleanup);
    osc.onended = () => {
      stopped = true;
      activeRingtoneStoppers = activeRingtoneStoppers.filter((fn) => fn !== cleanup);
    };
  }

  try {
    osc.start(t0);
    osc.stop(tEnd + 0.03);
  } catch {
    stopped = true;
  }
}

/**
 * Crisp two-note ascending chime (`C6 -> G6` soft bell harmonic) for incoming SMS.
 */
export function playSmsChime(volumePct = 75): void {
  if (isLinuxNativeAudio()) {
    void api.sound.playCue("sms", Math.round(volumePct)).catch(() => {});
    return;
  }
  const master = clampGain(volumePct);
  if (master <= 0.0001) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  void ensureResumed(ctx).then((ok) => {
    if (!ok) return;
    // Note 1: C6 (1046.50 Hz) + gentle 2x shimmer
    scheduleTone(ctx, {
      freq: 1046.5,
      type: "sine",
      startOffset: 0.0,
      attackSec: 0.008,
      decaySec: 0.28,
      peakGain: master * 0.72,
    });
    scheduleTone(ctx, {
      freq: 2093.0,
      type: "sine",
      startOffset: 0.0,
      attackSec: 0.006,
      decaySec: 0.14,
      peakGain: master * 0.14,
    });

    // Note 2: G6 (1567.98 Hz) ascending interval
    scheduleTone(ctx, {
      freq: 1567.98,
      type: "sine",
      startOffset: 0.11,
      attackSec: 0.008,
      decaySec: 0.42,
      peakGain: master * 0.8,
    });
    scheduleTone(ctx, {
      freq: 3135.96,
      type: "sine",
      startOffset: 0.11,
      attackSec: 0.006,
      decaySec: 0.18,
      peakGain: master * 0.13,
    });
  });
}

/**
 * Warmer, rounded marimba double-tap (`E5 -> A5`) for social & general app notifications.
 */
export function playAppNotificationSound(volumePct = 75): void {
  if (isLinuxNativeAudio()) {
    void api.sound.playCue("app", Math.round(volumePct)).catch(() => {});
    return;
  }
  const master = clampGain(volumePct);
  if (master <= 0.0001) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  void ensureResumed(ctx).then((ok) => {
    if (!ok) return;
    // Tap 1: E5 (659.25 Hz) warm triangle + sine body
    scheduleTone(ctx, {
      freq: 659.25,
      type: "triangle",
      startOffset: 0.0,
      attackSec: 0.006,
      decaySec: 0.17,
      peakGain: master * 0.65,
      lowPassHz: 2100,
    });
    scheduleTone(ctx, {
      freq: 659.25,
      type: "sine",
      startOffset: 0.0,
      attackSec: 0.006,
      decaySec: 0.2,
      peakGain: master * 0.45,
    });

    // Tap 2: A5 (880.00 Hz)
    scheduleTone(ctx, {
      freq: 880.0,
      type: "triangle",
      startOffset: 0.095,
      attackSec: 0.006,
      decaySec: 0.25,
      peakGain: master * 0.72,
      lowPassHz: 2300,
    });
    scheduleTone(ctx, {
      freq: 880.0,
      type: "sine",
      startOffset: 0.095,
      attackSec: 0.006,
      decaySec: 0.28,
      peakGain: master * 0.5,
    });
  });
}

function playRingtonePhrase(volumePct: number, trackForCancel: boolean): void {
  if (isLinuxNativeAudio()) {
    if (trackForCancel && ringtoneTimerId === null) return;
    void api.sound.playCue("call", Math.round(volumePct)).catch(() => {});
    return;
  }
  const master = clampGain(volumePct);
  if (master <= 0.0001) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  void ensureResumed(ctx).then((ok) => {
    if (!ok) return;
    if (trackForCancel && ringtoneTimerId === null) return;

    // Gentle D major marimba arpeggio (~1.6s phrase): D5 -> F#5 -> A5 -> D6
    const notes: Array<{ freq: number; offset: number; decay: number; gain: number }> = [
      { freq: 587.33, offset: 0.0, decay: 0.42, gain: 0.64 },
      { freq: 739.99, offset: 0.21, decay: 0.42, gain: 0.68 },
      { freq: 880.0, offset: 0.42, decay: 0.46, gain: 0.72 },
      { freq: 1174.66, offset: 0.66, decay: 0.88, gain: 0.78 },
    ];

    for (const n of notes) {
      scheduleTone(ctx, {
        freq: n.freq,
        type: "sine",
        startOffset: n.offset,
        attackSec: 0.012,
        decaySec: n.decay,
        peakGain: master * n.gain,
        trackForRingtone: trackForCancel,
      });
      scheduleTone(ctx, {
        freq: n.freq * 2,
        type: "triangle",
        startOffset: n.offset,
        attackSec: 0.01,
        decaySec: n.decay * 0.48,
        peakGain: master * n.gain * 0.16,
        lowPassHz: 2800,
        trackForRingtone: trackForCancel,
      });
    }
  });
}

/**
 * Starts the looping incoming call ringtone if not already active.
 */
export function startCallRingtone(volumePct = 75): void {
  ringtoneVolume = volumePct;
  if (ringtoneTimerId !== null) return;

  ringtoneTimerId = window.setInterval(() => {
    playRingtonePhrase(ringtoneVolume, true);
  }, RINGTONE_INTERVAL_MS);

  playRingtonePhrase(ringtoneVolume, true);
}

export function updateCallRingtoneVolume(volumePct: number): void {
  ringtoneVolume = volumePct;
}

/**
 * Stops any playing or scheduled incoming call ringtone immediately.
 */
export function stopCallRingtone(): void {
  if (ringtoneTimerId !== null) {
    window.clearInterval(ringtoneTimerId);
    ringtoneTimerId = null;
  }
  const stoppers = activeRingtoneStoppers;
  activeRingtoneStoppers = [];
  for (const fn of stoppers) {
    fn();
  }
}

/** Plays a single non-looping preview phrase of the incoming call ringtone. */
export function previewCallRingtone(volumePct = 75): void {
  playRingtonePhrase(volumePct, false);
}

export function isSmsPackage(packageName: string | null | undefined): boolean {
  if (!packageName) return false;
  const lower = packageName.trim().toLowerCase();
  if (SMS_PACKAGES.has(lower) || SMS_PACKAGES.has(packageName.trim())) return true;
  return (
    lower.endsWith(".mms") ||
    lower.endsWith(".messaging") ||
    lower === "com.android.sms"
  );
}

/**
 * Plays the SMS chime if enabled, deduplicating triggers within 2.5 seconds so an
 * incoming SMS firing both `notification_posted` and `sms_live_updated` rings once.
 */
export function triggerSmsAudio(prefs: SoundPreferences): void {
  if (!prefs.enabled || !prefs.smsSound) return;
  const now = Date.now();
  if (now - lastSmsSoundAt < SMS_DEDUP_WINDOW_MS) return;
  lastSmsSoundAt = now;
  playSmsChime(prefs.volume);
}

/**
 * Routes incoming app notification audio to SMS chime vs social/app marimba pop.
 */
export function triggerNotificationAudio(
  packageName: string | null | undefined,
  prefs: SoundPreferences,
): void {
  if (!prefs.enabled) return;
  if (isSmsPackage(packageName)) {
    triggerSmsAudio(prefs);
    return;
  }
  if (!prefs.appSound) return;
  playAppNotificationSound(prefs.volume);
}
