import type { AppLanguage, ThemeMode } from "./theme";

/**
 * Frontend mirror of the backend event/command payloads.
 * Wire protocol lives in docs/PROTOCOL.md — keep these in sync.
 */

export interface DeviceInfo {
  id: string;
  name: string;
  model: string | null;
  platform: string;
  osVersion: string | null;
  appVersion: string | null;
}

export interface BatteryInfo {
  level: number;
  charging: boolean;
}

export type NetworkType = "wifi" | "cellular" | "ethernet" | "none";

export interface NetworkInfo {
  type: NetworkType;
  ssid?: string | null;
  signal?: number | null;
}

export interface DeviceStatus {
  battery: BatteryInfo;
  network?: NetworkInfo | null;
  sims?: SimCardInfo[];
}

export type ActiveTransport = "wifi" | "usb" | "bluetooth";
export type ConnectionMode = "auto" | "wifi" | "usb" | "bluetooth";

export interface ConnectionSnapshot {
  connected: boolean;
  device: DeviceInfo | null;
  deviceStatus: DeviceStatus | null;
  activeTransport: ActiveTransport | null;
  remoteAddr: string | null;
  connectedAt: number | null;
}

export interface UsbBridgeStatus {
  adbAvailable: boolean;
  autoBridgeEnabled: boolean;
  activePort: number;
  usbDevices: AdbDevice[];
  bridgedSerials: string[];
  lastError: string | null;
}

export interface PairedBluetoothDevice {
  address: string;
  name: string;
  connected: boolean;
}

export interface BluetoothStatus {
  supported: boolean;
  available: boolean;
  powered: boolean;
  listening: boolean;
  adapterName: string | null;
  address: string | null;
  pairedDevices: PairedBluetoothDevice[];
  message: string | null;
}

export interface ServerStatus {
  running: boolean;
  port: number;
  error: string | null;
}

export interface PhoneNotification {
  key: string;
  packageName: string;
  appName: string;
  title: string;
  text: string;
  bigText?: string | null;
  subText?: string | null;
  postedAt: number;
  canReply: boolean;
  isOngoing?: boolean;
  category?: string | null;
  iconBase64?: string | null;
  /** Extracted OTP code (desktop-side). */
  otp: string | null;
  receivedAt: number;
  /** Toast presentation kind (`notification` vs `clipboard` vs `file`). */
  toastKind?: "notification" | "clipboard" | "file";
  /** Saved local path for `file` toasts. */
  filePath?: string | null;
  /** Whether a clipboard toast was already applied to the PC clipboard. */
  autoCopied?: boolean;
  /** Optional override for the floating toast auto-dismiss duration (ms). */
  toastDurationMs?: number | null;
  /** Most recent reply sent from either the popup toast or main feed. */
  lastReply?: { text: string; ts: number } | null;
}

export interface NotificationRepliedEvent {
  key: string;
  text: string;
  ts: number;
}

export interface OtpEvent {
  code: string;
  notificationKey: string;
  appName: string;
  title: string;
  copied: boolean;
  ts: number;
}

export type ClipSource = "pc" | "phone";

export interface ClipboardEntry {
  id: string;
  text: string;
  source: ClipSource;
  ts: number;
  synced: boolean;
}

export interface PairingInfo {
  host: string;
  altHosts: string[];
  port: number;
  token: string;
  deviceName: string;
  desktopId: string;
  protocolVersion: number;
  btAddress?: string | null;
  qrPayload: string;
}

export type NotificationStyle = "custom" | "native";
export type PhoneClipboardMode = "ask" | "auto";

export interface Settings {
  deviceName: string;
  port: number;
  autoOtp: boolean;
  clipboardSync: boolean;
  phoneClipboardMode: PhoneClipboardMode;
  nativeNotifications: boolean;
  notificationStyle: NotificationStyle;
  toastDurationSecs: number;
  minimizeToTray: boolean;
  connectionMode: ConnectionMode;
  usbAutoBridge: boolean;
  downloadDir?: string | null;
  theme: ThemeMode;
  language: AppLanguage;
}

export const DEFAULT_SETTINGS: Settings = {
  deviceName: "Seam Desktop",
  port: 51820,
  autoOtp: true,
  clipboardSync: true,
  phoneClipboardMode: "ask",
  nativeNotifications: true,
  notificationStyle: "custom",
  toastDurationSecs: 5,
  minimizeToTray: true,
  connectionMode: "auto",
  usbAutoBridge: true,
  downloadDir: null,
  theme: "dark",
  language: "en",
};

export type ViewId =
  | "notifications"
  | "clipboard"
  | "pairing"
  | "mirror"
  | "settings"
  | "calls"
  | "contacts"
  | "messages"
  | "files";

export interface MirrorToolsStatus {
  adbAvailable: boolean;
  adbVersion: string | null;
  scrcpyAvailable: boolean;
  scrcpyVersion: string | null;
}

export type AdbTransport = "usb" | "wifi";

export interface AdbDevice {
  serial: string;
  state: string;
  transport: AdbTransport;
  model: string | null;
  product: string | null;
}

export type MirrorMode = "mirror" | "app_stream";
export type MirrorKeyboardMode = "sdk" | "uhid";
export type MirrorPresetId = "balanced" | "ultra" | "low" | "custom";

export interface ScrcpyLaunchConfig {
  serial: string;
  maxSize: number;
  videoBitRate: string;
  maxFps: number;
  turnScreenOff: boolean;
  stayAwake: boolean;
  alwaysOnTop: boolean;
  forwardAudio: boolean;
  keyboardMode: MirrorKeyboardMode;
  mode: MirrorMode;
  appPackage?: string | null;
  windowTitle?: string | null;
}

export interface ScrcpyStatus {
  running: boolean;
  serial: string | null;
  mode: MirrorMode | string | null;
  appPackage: string | null;
  startedAt: number | null;
  exitCode: number | null;
  error: string | null;
}

export interface ScrcpyLogEvent {
  level: "info" | "warn" | "error" | "cmd" | string;
  line: string;
  timestamp: number;
}

export type AdbKeyAction =
  | "back"
  | "home"
  | "recents"
  | "vol_up"
  | "vol_down"
  | "mute"
  | "power";

export interface MirrorPreferences {
  preset: MirrorPresetId;
  maxSize: number;
  videoBitRate: string;
  maxFps: number;
  keyboardMode: MirrorKeyboardMode;
  turnScreenOff: boolean;
  stayAwake: boolean;
  alwaysOnTop: boolean;
  forwardAudio: boolean;
  mode: MirrorMode;
  appPackage: string;
}

export type CallState = "ringing" | "dialing" | "active" | "idle";
export type CallDirection = "incoming" | "outgoing";
export type CallActionKind = "answer" | "reject" | "end" | "silence_ringer" | "dial";

export interface CallStateEvent {
  callId: string;
  state: CallState;
  direction: CallDirection;
  phoneNumber: string;
  contactName: string | null;
  photoBase64: string | null;
  startedAt: number;
  connectedAt: number | null;
  ringerSilenced?: boolean;
}

export interface SoundPreferences {
  enabled: boolean;
  volume: number;
  callRingtone: boolean;
  smsSound: boolean;
  appSound: boolean;
}

export type CallType = "incoming" | "outgoing" | "missed" | "rejected";

export interface CallLogEntry {
  id: string;
  phoneNumber: string;
  contactName: string | null;
  callType: CallType;
  timestamp: number;
  durationSec: number;
}

export interface CallLogResponse {
  requestId: string;
  items: CallLogEntry[];
}

export interface ContactPhone {
  number: string;
  label: string;
}

export interface ContactEntry {
  id: string;
  displayName: string;
  starred: boolean;
  phones: ContactPhone[];
}

export interface ContactsResponse {
  requestId: string;
  items: ContactEntry[];
}

export interface PhoneErrorEvent {
  code: string;
  message: string | null;
  ref: string | null;
}

export interface SimCardInfo {
  subscriptionId: number;
  displayName: string;
  slotIndex: number;
}

export type SmsDirection = "incoming" | "outgoing";
export type SmsDeliveryStatus = "received" | "sending" | "sent" | "failed";

export interface SmsThreadSummary {
  threadId: string;
  address: string;
  contactName: string | null;
  snippet: string;
  timestamp: number;
  unreadCount: number;
  messageCount: number;
}

export interface SmsThreadsResponse {
  requestId: string;
  sims: SimCardInfo[];
  threads: SmsThreadSummary[];
}

export interface SmsMessage {
  id: string;
  threadId: string;
  address: string;
  body: string;
  timestamp: number;
  direction: SmsDirection;
  status: SmsDeliveryStatus;
  read: boolean;
  /** Desktop-only error note for failed optimistic sends. */
  error?: string | null;
}

export interface SmsMessagesResponse {
  requestId: string;
  threadId: string;
  address: string;
  contactName: string | null;
  messages: SmsMessage[];
}

export interface SmsSendResult {
  requestId: string;
  success: boolean;
  threadId: string | null;
  messageId: string | null;
  error: string | null;
}

export interface SmsUpdatedEvent {
  threadId: string;
  address: string;
  contactName: string | null;
  latestMessage: SmsMessage;
}

export type TransferDirection = "pc_to_phone" | "phone_to_pc";
export type TransferStatus =
  | "queued"
  | "transferring"
  | "completed"
  | "failed"
  | "cancelled";

export interface FileTransferItem {
  transferId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  bytesTransferred: number;
  bytesPerSec: number;
  etaSec: number | null;
  direction: TransferDirection;
  status: TransferStatus;
  savedPath: string | null;
  error: string | null;
  startedAt: number;
  updatedAt: number;
}
