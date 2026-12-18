import { useEffect } from "react";
import { getDictionary, interpolate, translateBackendError } from "@/i18n/useI18n";
import { api, on } from "@/lib/ipc";
import {
  initSoundEngineUnlock,
  isLinuxNativeAudio,
  startCallRingtone,
  stopCallRingtone,
  triggerNotificationAudio,
  triggerSmsAudio,
  updateCallRingtoneVolume,
} from "@/lib/soundEngine";
import { applyPreferencesToDom, normalizeLanguage, readCachedLanguage } from "@/lib/theme";
import { useApp } from "@/store/app";

/** Subscribes to every backend event once and hydrates initial state. */
export function useBackendBridge(): void {
  const soundPrefs = useApp((s) => s.soundPrefs);
  const activeCall = useApp((s) => s.activeCall);

  useEffect(() => {
    void api.sound.syncPrefs(soundPrefs).catch(() => {});
    updateCallRingtoneVolume(soundPrefs.volume);
    if (!soundPrefs.enabled || !soundPrefs.callRingtone) {
      stopCallRingtone();
    } else if (activeCall?.state === "ringing" && !activeCall.ringerSilenced) {
      startCallRingtone(soundPrefs.volume);
    }
  }, [
    soundPrefs,
    soundPrefs.enabled,
    soundPrefs.callRingtone,
    soundPrefs.volume,
    activeCall?.state,
    activeCall?.ringerSilenced,
  ]);

  useEffect(() => {
    let disposed = false;
    initSoundEngineUnlock();
    const s = useApp.getState();
    const subscribe = <K extends Parameters<typeof on>[0]>(
      event: K,
      handler: Parameters<typeof on<K>>[1],
    ) =>
      on(event, (payload) => {
        if (!disposed) {
          handler(payload);
        }
      });
    const unlisteners = [
      subscribe("connection_state", (c) => {
        const prev = useApp.getState().connection;
        s.setConnection(c);
        if (!c.connected) {
          stopCallRingtone();
        }
        const dict = getDictionary(
          normalizeLanguage(useApp.getState().settings?.language ?? readCachedLanguage()),
        );
        if (c.connected && !prev.connected && c.device) {
          s.toast("success", interpolate(dict.common.deviceConnectedToast, { name: c.device.name }));
        } else if (!c.connected && prev.connected && prev.device) {
          s.toast(
            "info",
            interpolate(dict.common.deviceDisconnectedToast, { name: prev.device.name }),
          );
        }
      }),
      subscribe("device_status", s.setDeviceStatus),
      subscribe("notification_posted", (n) => {
        const alreadyExists = useApp
          .getState()
          .notifications.some(
            (x) => x.key === n.key && x.text === n.text && x.bigText === n.bigText,
          );
        s.upsertNotification(n);
        if (!n.isOngoing && !alreadyExists && !isLinuxNativeAudio()) {
          triggerNotificationAudio(n.packageName, useApp.getState().soundPrefs);
        }
      }),
      subscribe("notification_removed", ({ key }) => s.removeNotification(key)),
      subscribe("notification_replied", ({ key, text, ts }) => {
        s.markNotificationReplied(key, text, ts);
      }),
      subscribe("clipboard_entry", s.addClipboard),
      subscribe("otp_detected", s.setOtp),
      subscribe("server_state", s.setServer),
      subscribe("pairing_changed", s.setPairing),
      subscribe("settings_changed", (nextSettings) => {
        s.setSettings(nextSettings);
        applyPreferencesToDom(nextSettings.theme, nextSettings.language);
      }),
      subscribe("usb_bridge_changed", s.setUsbBridge),
      subscribe("bluetooth_status_changed", s.setBluetoothStatus),
      subscribe("scrcpy_state_changed", (st) => {
        const prev = useApp.getState().scrcpyStatus;
        s.setScrcpyStatus(st);
        if (!st.running && prev.running && st.error) {
          s.toast("error", st.error);
        }
      }),
      subscribe("scrcpy_log", s.pushScrcpyLog),
      subscribe("call_state_changed", (call) => {
        s.setActiveCall(call.state === "idle" ? null : call);
        const prefs = useApp.getState().soundPrefs;
        if (
          call.state === "ringing" &&
          !call.ringerSilenced &&
          prefs.enabled &&
          prefs.callRingtone
        ) {
          startCallRingtone(prefs.volume);
        } else {
          stopCallRingtone();
        }
      }),
      subscribe("call_log_updated", (resp) => {
        s.setCallLog(resp.items);
      }),
      subscribe("contacts_updated", (resp) => {
        s.setContacts(resp.items);
      }),
      subscribe("phone_error", (err) => {
        if (err.code === "permission_denied_call_log") {
          s.setCallLogPermissionMissing(true);
        } else if (err.code === "permission_denied_contacts") {
          s.setContactsPermissionMissing(true);
        } else if (
          err.code === "permission_denied" ||
          err.code === "sms_threads_failed" ||
          err.code === "sms_messages_failed"
        ) {
          s.setSmsPermissionMissing(true);
        } else if (err.message) {
          const dict = getDictionary(
            normalizeLanguage(useApp.getState().settings?.language ?? readCachedLanguage()),
          );
          s.toast("error", translateBackendError(err.message, dict));
        }
      }),
      subscribe("sms_threads_updated", s.setSmsThreadsPayload),
      subscribe("sms_messages_updated", s.setSmsMessagesPayload),
      subscribe("sms_send_result", (res) => {
        s.applySmsSendResult(res);
        if (!res.success && res.error) {
          s.toast("error", res.error);
        }
      }),
      subscribe("sms_live_updated", (upd) => {
        s.applySmsLiveUpdate(upd);
        if (upd.latestMessage.direction === "incoming" && !isLinuxNativeAudio()) {
          triggerSmsAudio(useApp.getState().soundPrefs);
        }
      }),
      subscribe("file_transfer_updated", s.upsertFileTransfer),
      subscribe("file_transfers_cleared", s.setFileTransfers),
    ];

    // Initial hydration (events emitted before mount are not replayed).
    api.getConnectionState().then(s.setConnection).catch(() => {});
    api.getServerStatus().then(s.setServer).catch(() => {});
    api.getSettings().then((loaded) => {
      s.setSettings(loaded);
      applyPreferencesToDom(loaded.theme, loaded.language);
    }).catch(() => {});
    api.getPairingInfo().then(s.setPairing).catch(() => {});
    api.mirror.getStatus().then(s.setScrcpyStatus).catch(() => {});
    api.calls
      .getActiveCall()
      .then((c) => {
        s.setActiveCall(c && c.state !== "idle" ? c : null);
        const prefs = useApp.getState().soundPrefs;
        if (
          c &&
          c.state === "ringing" &&
          !c.ringerSilenced &&
          prefs.enabled &&
          prefs.callRingtone
        ) {
          startCallRingtone(prefs.volume);
        }
      })
      .catch(() => {});
    api.files.list().then(s.setFileTransfers).catch(() => {});
    api.files.getDownloadDir().then(s.setDownloadDir).catch(() => {});
    api.usb.getStatus().then(s.setUsbBridge).catch(() => {});
    api.bluetooth.getStatus().then(s.setBluetoothStatus).catch(() => {});

    return () => {
      disposed = true;
      stopCallRingtone();
      unlisteners.forEach((p) => void p.then((un) => un()));
    };
  }, []);
}
