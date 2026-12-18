/** Typed wrappers around Tauri commands and events. */
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  AdbDevice,
  AdbKeyAction,
  BluetoothStatus,
  CallActionKind,
  CallLogResponse,
  CallStateEvent,
  ClipboardEntry,
  ConnectionMode,
  ConnectionSnapshot,
  ContactsResponse,
  DeviceStatus,
  FileTransferItem,
  MirrorToolsStatus,
  NotificationRepliedEvent,
  OtpEvent,
  PairingInfo,
  PhoneErrorEvent,
  PhoneNotification,
  ScrcpyLaunchConfig,
  ScrcpyLogEvent,
  ScrcpyStatus,
  ServerStatus,
  Settings,
  SoundPreferences,
  SmsMessagesResponse,
  SmsSendResult,
  SmsThreadsResponse,
  SmsUpdatedEvent,
  UsbBridgeStatus,
} from "./types";

export const inTauri = (): boolean => isTauri();

function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!inTauri()) {
    return Promise.reject(new Error(`"${cmd}" requires the Tauri runtime`));
  }
  return invoke<T>(cmd, args);
}

export const api = {
  getPairingInfo: () => call<PairingInfo>("get_pairing_info"),
  regenerateToken: () => call<PairingInfo>("regenerate_token"),
  getSettings: () => call<Settings>("get_settings"),
  updateSettings: (settings: Settings) => call<Settings>("update_settings", { settings }),
  getConnectionState: () => call<ConnectionSnapshot>("get_connection_state"),
  getServerStatus: () => call<ServerStatus>("get_server_status"),
  restartServer: () => call<void>("restart_server"),
  sendReply: (key: string, text: string) => call<void>("send_reply", { key, text }),
  dismissNotification: (key: string) => call<void>("dismiss_notification", { key }),
  getToastQueue: () => call<PhoneNotification[]>("get_toast_queue"),
  dismissToastOnly: (key: string) => call<PhoneNotification[]>("dismiss_toast_only", { key }),
  syncToastWindow: (height: number, focus: boolean) =>
    call<void>("sync_toast_window", { height, focus }),
  hideToastWindow: () => call<void>("hide_toast_window"),
  focusMainWindow: () => call<void>("focus_main_window"),
  closeMainWindow: () => call<void>("close_main_window"),
  pushClipboard: (text: string) => call<void>("push_clipboard", { text }),
  disconnectDevice: () => call<boolean>("disconnect_device"),
  copyToClipboard: (text: string) => call<void>("copy_to_clipboard", { text }),
  usb: {
    getStatus: () => call<UsbBridgeStatus>("get_usb_bridge_status"),
    setAutoBridge: (enabled: boolean) => call<UsbBridgeStatus>("set_usb_auto_bridge", { enabled }),
    setupReverse: (serial?: string) =>
      call<UsbBridgeStatus>("setup_usb_reverse", { serial: serial ?? null }),
    removeReverse: (serial?: string) =>
      call<UsbBridgeStatus>("remove_usb_reverse", { serial: serial ?? null }),
  },
  bluetooth: {
    getStatus: () => call<BluetoothStatus>("get_bluetooth_status"),
    refreshDevices: () => call<BluetoothStatus>("refresh_bluetooth_devices"),
  },
  getConnectionMode: () => call<ConnectionMode>("get_connection_mode"),
  setConnectionMode: (mode: ConnectionMode) => call<Settings>("set_connection_mode", { mode }),
  files: {
    sendFiles: (paths: string[]) => call<FileTransferItem[]>("send_files_to_phone", { paths }),
    cancel: (transferId: string) => call<void>("cancel_file_transfer", { transferId }),
    list: () => call<FileTransferItem[]>("get_file_transfers"),
    clearHistory: () => call<FileTransferItem[]>("clear_file_transfer_history"),
    getDownloadDir: () => call<string>("get_download_dir"),
    setDownloadDir: (path: string) => call<string>("set_download_dir", { path }),
    openFile: (path: string) => call<void>("open_file_path", { path }),
    revealInFolder: (path: string) => call<void>("reveal_file_in_folder", { path }),
    pickFiles: () => call<string[]>("pick_files_to_send"),
    pickFolder: () => call<string | null>("pick_download_folder"),
  },
  mirror: {
    checkTools: () => call<MirrorToolsStatus>("check_mirror_tools"),
    listDevices: () => call<AdbDevice[]>("list_adb_devices"),
    enableWireless: (usbSerial: string) => call<string>("enable_wireless_adb", { usbSerial }),
    connectWireless: (address: string) => call<string>("connect_wireless_adb", { address }),
    disconnectWireless: (address: string) => call<string>("disconnect_wireless_adb", { address }),
    start: (config: ScrcpyLaunchConfig) => call<ScrcpyStatus>("start_scrcpy", { config }),
    stop: (serial?: string) => call<ScrcpyStatus>("stop_scrcpy", { serial }),
    getStatus: () => call<ScrcpyStatus>("get_scrcpy_status"),
    listApps: (serial: string) => call<string[]>("list_device_apps", { serial }),
    sendKey: (serial: string, action: AdbKeyAction) =>
      call<void>("send_adb_keyevent", { serial, action }),
  },
  calls: {
    sendAction: (
      action: CallActionKind,
      phoneNumber?: string,
      subscriptionId?: number | null,
    ) =>
      call<void>("send_call_action", {
        action,
        phoneNumber,
        subscriptionId: subscriptionId ?? null,
      }),
    requestCallLog: (limit = 100) => call<string>("request_call_log", { limit }),
    requestContacts: () => call<string>("request_contacts"),
    getActiveCall: () => call<CallStateEvent | null>("get_active_call"),
  },
  sms: {
    requestThreads: (limit = 50) => call<string>("request_sms_threads", { limit }),
    requestMessages: (threadId: string, address?: string, limit = 100) =>
      call<string>("request_sms_messages", { threadId, address, limit }),
    send: (address: string, body: string, subscriptionId?: number | null) =>
      call<string>("send_sms", { address, body, subscriptionId }),
  },
  sound: {
    syncPrefs: (prefs: SoundPreferences) => call<void>("sync_sound_prefs", { prefs }),
    playCue: (kind: "sms" | "app" | "call", volume: number) =>
      call<void>("play_sound_cue", { kind, volume }),
  },
};

/** Map of backend event names → payload types. */
export interface BackendEvents {
  connection_state: ConnectionSnapshot;
  device_status: DeviceStatus;
  notification_posted: PhoneNotification;
  notification_removed: { key: string };
  notification_replied: NotificationRepliedEvent;
  toast_queue_updated: PhoneNotification[];
  clipboard_entry: ClipboardEntry;
  otp_detected: OtpEvent;
  server_state: ServerStatus;
  pairing_changed: PairingInfo;
  settings_changed: Settings;
  usb_bridge_changed: UsbBridgeStatus;
  bluetooth_status_changed: BluetoothStatus;
  scrcpy_state_changed: ScrcpyStatus;
  scrcpy_log: ScrcpyLogEvent;
  call_state_changed: CallStateEvent;
  call_log_updated: CallLogResponse;
  contacts_updated: ContactsResponse;
  phone_error: PhoneErrorEvent;
  sms_threads_updated: SmsThreadsResponse;
  sms_messages_updated: SmsMessagesResponse;
  sms_send_result: SmsSendResult;
  sms_live_updated: SmsUpdatedEvent;
  file_transfer_updated: FileTransferItem;
  file_transfers_cleared: FileTransferItem[];
}

export function on<K extends keyof BackendEvents>(
  event: K,
  handler: (payload: BackendEvents[K]) => void,
): Promise<UnlistenFn> {
  if (!inTauri()) return Promise.resolve(() => {});
  return listen<BackendEvents[K]>(event, (e) => handler(e.payload));
}

/** Copy through the backend (no echo to phone); fall back to the web API. */
export async function copyText(text: string): Promise<void> {
  try {
    await api.copyToClipboard(text);
  } catch {
    await navigator.clipboard.writeText(text);
  }
}
