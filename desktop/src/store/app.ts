import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { DEFAULT_SOUND_PREFS } from "@/lib/soundEngine";
import type {
  BluetoothStatus,
  CallLogEntry,
  CallStateEvent,
  ClipboardEntry,
  ConnectionSnapshot,
  ContactEntry,
  DeviceStatus,
  FileTransferItem,
  MirrorPreferences,
  OtpEvent,
  PairingInfo,
  PhoneNotification,
  ScrcpyLogEvent,
  ScrcpyStatus,
  ServerStatus,
  Settings,
  SimCardInfo,
  SmsMessage,
  SmsMessagesResponse,
  SmsSendResult,
  SmsThreadSummary,
  SmsThreadsResponse,
  SmsUpdatedEvent,
  SoundPreferences,
  UsbBridgeStatus,
  ViewId,
} from "@/lib/types";

const MAX_NOTIFICATIONS = 250;
const MAX_CLIPBOARD = 100;
const MAX_SCRCPY_LOG = 300;

export type ToastKind = "success" | "error" | "info";
export interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

const DISCONNECTED: ConnectionSnapshot = {
  connected: false,
  device: null,
  deviceStatus: null,
  activeTransport: null,
  remoteAddr: null,
  connectedAt: null,
};

const IDLE_SCRCPY: ScrcpyStatus = {
  running: false,
  serial: null,
  mode: null,
  appPackage: null,
  startedAt: null,
  exitCode: null,
  error: null,
};

export const DEFAULT_MIRROR_PREFS: MirrorPreferences = {
  preset: "balanced",
  maxSize: 1920,
  videoBitRate: "8M",
  maxFps: 60,
  keyboardMode: "sdk",
  turnScreenOff: false,
  stayAwake: true,
  alwaysOnTop: false,
  forwardAudio: true,
  mode: "mirror",
  appPackage: "",
};

interface AppStore {
  view: ViewId;
  connection: ConnectionSnapshot;
  server: ServerStatus | null;
  settings: Settings | null;
  pairing: PairingInfo | null;
  notifications: PhoneNotification[];
  otp: OtpEvent | null;
  clipboard: ClipboardEntry[];
  usbBridge: UsbBridgeStatus | null;
  bluetoothStatus: BluetoothStatus | null;
  scrcpyStatus: ScrcpyStatus;
  scrcpyLogs: ScrcpyLogEvent[];
  mirrorPrefs: MirrorPreferences;
  soundPrefs: SoundPreferences;
  preferredCallSimId: number | null;
  activeCall: CallStateEvent | null;
  callLog: CallLogEntry[];
  callLogLoading: boolean;
  callLogPermissionMissing: boolean;
  contacts: ContactEntry[];
  contactsLoading: boolean;
  contactsPermissionMissing: boolean;
  dialDraft: string;
  smsSims: SimCardInfo[];
  smsThreads: SmsThreadSummary[];
  smsMessagesByThread: Record<string, SmsMessage[]>;
  smsThreadsLoading: boolean;
  smsMessagesLoading: boolean;
  smsPermissionMissing: boolean;
  activeSmsThreadId: string | null;
  newSmsRecipient: { address: string; contactName: string | null } | null;
  fileTransfers: FileTransferItem[];
  downloadDir: string;
  toasts: Toast[];

  setView: (view: ViewId) => void;
  setConnection: (c: ConnectionSnapshot) => void;
  setDeviceStatus: (s: DeviceStatus) => void;
  setServer: (s: ServerStatus) => void;
  setSettings: (s: Settings) => void;
  setPairing: (p: PairingInfo) => void;
  upsertNotification: (n: PhoneNotification) => void;
  markNotificationReplied: (key: string, text: string, ts: number) => void;
  removeNotification: (key: string) => void;
  clearNotifications: () => void;
  setOtp: (o: OtpEvent | null) => void;
  addClipboard: (e: ClipboardEntry) => void;
  removeClipboard: (id: string) => void;
  clearClipboard: () => void;
  setUsbBridge: (u: UsbBridgeStatus) => void;
  setBluetoothStatus: (b: BluetoothStatus) => void;
  setScrcpyStatus: (st: ScrcpyStatus) => void;
  pushScrcpyLog: (e: ScrcpyLogEvent) => void;
  clearScrcpyLogs: () => void;
  updateMirrorPrefs: (patch: Partial<MirrorPreferences>) => void;
  updateSoundPrefs: (patch: Partial<SoundPreferences>) => void;
  setPreferredCallSimId: (subId: number | null) => void;
  setActiveCall: (call: CallStateEvent | null) => void;
  setCallLog: (items: CallLogEntry[]) => void;
  setCallLogLoading: (v: boolean) => void;
  setCallLogPermissionMissing: (v: boolean) => void;
  setContacts: (items: ContactEntry[]) => void;
  setContactsLoading: (v: boolean) => void;
  setContactsPermissionMissing: (v: boolean) => void;
  setDialDraft: (v: string) => void;
  setSmsThreadsLoading: (v: boolean) => void;
  setSmsMessagesLoading: (v: boolean) => void;
  setSmsPermissionMissing: (v: boolean) => void;
  setSmsThreadsPayload: (resp: SmsThreadsResponse) => void;
  setSmsMessagesPayload: (resp: SmsMessagesResponse) => void;
  addOptimisticSms: (
    requestId: string,
    threadKey: string,
    address: string,
    contactName: string | null,
    body: string,
  ) => void;
  applySmsSendResult: (res: SmsSendResult) => void;
  applySmsLiveUpdate: (upd: SmsUpdatedEvent) => void;
  selectSmsThread: (threadId: string | null) => void;
  startNewSms: () => void;
  openSmsForRecipient: (address: string, contactName?: string | null) => void;
  setFileTransfers: (items: FileTransferItem[]) => void;
  upsertFileTransfer: (item: FileTransferItem) => void;
  setDownloadDir: (dir: string) => void;
  toast: (kind: ToastKind, message: string) => void;
  dismissToast: (id: number) => void;
}

let toastSeq = 0;

export const useApp = create<AppStore>()(
  persist(
    (set, get) => ({
      view: "notifications",
      connection: DISCONNECTED,
      server: null,
      settings: null,
      pairing: null,
      notifications: [],
      otp: null,
      clipboard: [],
      usbBridge: null,
      bluetoothStatus: null,
      scrcpyStatus: IDLE_SCRCPY,
      scrcpyLogs: [],
      mirrorPrefs: DEFAULT_MIRROR_PREFS,
      soundPrefs: DEFAULT_SOUND_PREFS,
      preferredCallSimId: null,
      activeCall: null,
      callLog: [],
      callLogLoading: false,
      callLogPermissionMissing: false,
      contacts: [],
      contactsLoading: false,
      contactsPermissionMissing: false,
      dialDraft: "",
      smsSims: [],
      smsThreads: [],
      smsMessagesByThread: {},
      smsThreadsLoading: false,
      smsMessagesLoading: false,
      smsPermissionMissing: false,
      activeSmsThreadId: null,
      newSmsRecipient: null,
      fileTransfers: [],
      downloadDir: "",
      toasts: [],

      setView: (view) => set({ view }),
      setConnection: (connection) =>
        set((s) =>
          connection.connected
            ? {
                connection,
                smsSims:
                  connection.deviceStatus?.sims && connection.deviceStatus.sims.length > 0
                    ? connection.deviceStatus.sims
                    : s.smsSims,
              }
            : {
                connection,
                activeCall: null,
                smsSims: [],
                callLogLoading: false,
                contactsLoading: false,
                callLogPermissionMissing: s.callLogPermissionMissing,
                contactsPermissionMissing: s.contactsPermissionMissing,
              },
        ),
      setDeviceStatus: (deviceStatus) =>
        set((s) => ({
          connection: { ...s.connection, deviceStatus },
          smsSims:
            deviceStatus.sims && deviceStatus.sims.length > 0 ? deviceStatus.sims : s.smsSims,
        })),
      setServer: (server) => set({ server }),
      setSettings: (settings) => set({ settings }),
      setPairing: (pairing) => set({ pairing }),

      upsertNotification: (n) =>
        set((s) => {
          const prev = s.notifications.find((x) => x.key === n.key);
          const merged: PhoneNotification = prev?.lastReply
            ? { ...n, lastReply: n.lastReply ?? prev.lastReply }
            : n;
          const rest = s.notifications.filter((x) => x.key !== n.key);
          return { notifications: [merged, ...rest].slice(0, MAX_NOTIFICATIONS) };
        }),
      markNotificationReplied: (key, text, ts) =>
        set((s) => ({
          notifications: s.notifications.map((n) =>
            n.key === key ? { ...n, lastReply: { text, ts } } : n,
          ),
        })),
      removeNotification: (key) =>
        set((s) => ({ notifications: s.notifications.filter((x) => x.key !== key) })),
      clearNotifications: () => set({ notifications: [] }),
      setOtp: (otp) => set({ otp }),

      addClipboard: (e) =>
        set((s) => {
          // Collapse consecutive duplicates.
          const rest = s.clipboard.filter((x) => x.text !== e.text);
          return { clipboard: [e, ...rest].slice(0, MAX_CLIPBOARD) };
        }),
      removeClipboard: (id) => set((s) => ({ clipboard: s.clipboard.filter((x) => x.id !== id) })),
      clearClipboard: () => set({ clipboard: [] }),

      setUsbBridge: (usbBridge) => set({ usbBridge }),
      setBluetoothStatus: (bluetoothStatus) => set({ bluetoothStatus }),
      setScrcpyStatus: (scrcpyStatus) => set({ scrcpyStatus }),
      pushScrcpyLog: (e) =>
        set((s) => ({ scrcpyLogs: [...s.scrcpyLogs, e].slice(-MAX_SCRCPY_LOG) })),
      clearScrcpyLogs: () => set({ scrcpyLogs: [] }),
      updateMirrorPrefs: (patch) =>
        set((s) => ({ mirrorPrefs: { ...DEFAULT_MIRROR_PREFS, ...s.mirrorPrefs, ...patch } })),
      updateSoundPrefs: (patch) =>
        set((s) => ({ soundPrefs: { ...DEFAULT_SOUND_PREFS, ...s.soundPrefs, ...patch } })),
      setPreferredCallSimId: (preferredCallSimId) => set({ preferredCallSimId }),
      setActiveCall: (activeCall) => set({ activeCall }),
      setCallLog: (callLog) =>
        set({ callLog, callLogLoading: false, callLogPermissionMissing: false }),
      setCallLogLoading: (callLogLoading) => set({ callLogLoading }),
      setCallLogPermissionMissing: (callLogPermissionMissing) =>
        set({ callLogPermissionMissing, callLogLoading: false }),
      setContacts: (contacts) =>
        set({ contacts, contactsLoading: false, contactsPermissionMissing: false }),
      setContactsLoading: (contactsLoading) => set({ contactsLoading }),
      setContactsPermissionMissing: (contactsPermissionMissing) =>
        set({ contactsPermissionMissing, contactsLoading: false }),
      setDialDraft: (dialDraft) => set({ dialDraft }),
      setSmsThreadsLoading: (smsThreadsLoading) => set({ smsThreadsLoading }),
      setSmsMessagesLoading: (smsMessagesLoading) => set({ smsMessagesLoading }),
      setSmsPermissionMissing: (smsPermissionMissing) =>
        set({ smsPermissionMissing, smsThreadsLoading: false, smsMessagesLoading: false }),

      setSmsThreadsPayload: (resp) =>
        set((s) => ({
          smsSims: resp.sims.length > 0 ? resp.sims : s.smsSims,
          smsThreads: resp.threads,
          smsThreadsLoading: false,
          smsPermissionMissing: false,
          activeSmsThreadId:
            s.newSmsRecipient !== null
              ? s.activeSmsThreadId
              : s.activeSmsThreadId && resp.threads.some((t) => t.threadId === s.activeSmsThreadId)
                ? s.activeSmsThreadId
                : (resp.threads[0]?.threadId ?? null),
        })),

      setSmsMessagesPayload: (resp) =>
        set((s) => {
          const tid = resp.threadId || s.activeSmsThreadId || "";
          if (!tid) return { smsMessagesLoading: false };
          const existing = s.smsMessagesByThread[tid] ?? [];
          // Preserve any still-sending/failed optimistic entries not yet present on the phone.
          const pending = existing.filter(
            (m) =>
              m.id.startsWith("opt::") &&
              !resp.messages.some(
                (rm) =>
                  rm.direction === "outgoing" &&
                  rm.body === m.body &&
                  Math.abs(rm.timestamp - m.timestamp) < 60_000,
              ),
          );
          return {
            smsMessagesByThread: {
              ...s.smsMessagesByThread,
              [tid]: [...resp.messages, ...pending],
            },
            smsMessagesLoading: false,
            smsPermissionMissing: false,
          };
        }),

      addOptimisticSms: (requestId, threadKey, address, contactName, body) =>
        set((s) => {
          const ts = Date.now();
          const msg: SmsMessage = {
            id: `opt::${requestId}`,
            threadId: threadKey,
            address,
            body,
            timestamp: ts,
            direction: "outgoing",
            status: "sending",
            read: true,
          };
          const prevList = s.smsMessagesByThread[threadKey] ?? [];
          const hasThread = s.smsThreads.some((t) => t.threadId === threadKey);
          const nextThreads = hasThread
            ? s.smsThreads
                .map((t) =>
                  t.threadId === threadKey
                    ? {
                        ...t,
                        snippet: body.replace(/\n/g, " "),
                        timestamp: ts,
                        messageCount: t.messageCount + 1,
                      }
                    : t,
                )
                .sort((a, b) => b.timestamp - a.timestamp)
            : [
                {
                  threadId: threadKey,
                  address,
                  contactName,
                  snippet: body.replace(/\n/g, " "),
                  timestamp: ts,
                  unreadCount: 0,
                  messageCount: prevList.length + 1,
                },
                ...s.smsThreads,
              ];
          return {
            activeSmsThreadId: threadKey,
            newSmsRecipient: null,
            smsThreads: nextThreads,
            smsMessagesByThread: {
              ...s.smsMessagesByThread,
              [threadKey]: [...prevList, msg],
            },
          };
        }),

      applySmsSendResult: (res) =>
        set((s) => {
          const optId = `opt::${res.requestId}`;
          const nextMessagesByThread = { ...s.smsMessagesByThread };
          let matchedOldThread: string | null = null;

          for (const [tid, list] of Object.entries(nextMessagesByThread)) {
            const idx = list.findIndex((m) => m.id === optId);
            if (idx === -1) continue;
            matchedOldThread = tid;
            const updatedList = list.map((m, i) => {
              if (i !== idx) return m;
              return {
                ...m,
                id: res.success && res.messageId ? res.messageId : m.id,
                threadId: res.threadId || m.threadId,
                status: res.success ? ("sent" as const) : ("failed" as const),
                error: res.success ? null : (res.error ?? "Failed to send SMS"),
              };
            });
            nextMessagesByThread[tid] = updatedList;
            break;
          }

          if (!matchedOldThread) return s;

          let nextThreads = s.smsThreads;
          let nextActive = s.activeSmsThreadId;
          const targetTid = res.threadId;

          if (res.success && targetTid && targetTid !== matchedOldThread) {
            const movedMsgs = nextMessagesByThread[matchedOldThread] ?? [];
            const destMsgs = nextMessagesByThread[targetTid] ?? [];
            const merged = [...destMsgs];
            for (const m of movedMsgs) {
              if (!merged.some((x) => x.id === m.id)) merged.push(m);
            }
            nextMessagesByThread[targetTid] = merged.sort((a, b) => a.timestamp - b.timestamp);
            delete nextMessagesByThread[matchedOldThread];

            nextThreads = nextThreads.map((t) =>
              t.threadId === matchedOldThread ? { ...t, threadId: targetTid } : t,
            );
            if (nextActive === matchedOldThread) nextActive = targetTid;
          }

          return {
            smsMessagesByThread: nextMessagesByThread,
            smsThreads: nextThreads,
            activeSmsThreadId: nextActive,
          };
        }),

      applySmsLiveUpdate: (upd) =>
        set((s) => {
          const msg = upd.latestMessage;
          const tid = upd.threadId || msg.threadId;
          const existingList = s.smsMessagesByThread[tid] ?? [];
          let nextList: SmsMessage[];

          if (existingList.some((m) => m.id === msg.id)) {
            nextList = existingList.map((m) => (m.id === msg.id ? msg : m));
          } else {
            const optIdx =
              msg.direction === "outgoing"
                ? existingList.findIndex(
                    (m) =>
                      (m.id.startsWith("opt::") || m.status === "sending" || m.status === "sent") &&
                      m.direction === "outgoing" &&
                      m.body === msg.body &&
                      Math.abs(m.timestamp - msg.timestamp) < 60_000,
                  )
                : -1;
            if (optIdx >= 0) {
              nextList = existingList.map((m, i) => (i === optIdx ? msg : m));
            } else {
              nextList = [...existingList, msg];
            }
          }

          const isViewingThis = s.view === "messages" && s.activeSmsThreadId === tid;
          const prevThread = s.smsThreads.find((t) => t.threadId === tid);
          const nextUnread =
            msg.direction === "incoming" && !msg.read && !isViewingThis
              ? (prevThread?.unreadCount ?? 0) + 1
              : (prevThread?.unreadCount ?? 0);

          const updatedSummary: SmsThreadSummary = {
            threadId: tid,
            address: upd.address || msg.address,
            contactName: upd.contactName ?? prevThread?.contactName ?? null,
            snippet: msg.body.replace(/\n/g, " "),
            timestamp: msg.timestamp,
            unreadCount: nextUnread,
            messageCount: Math.max((prevThread?.messageCount ?? 0) + 1, nextList.length),
          };

          const restThreads = s.smsThreads.filter((t) => t.threadId !== tid);
          const nextThreads = [updatedSummary, ...restThreads].sort(
            (a, b) => b.timestamp - a.timestamp,
          );

          return {
            smsThreads: nextThreads,
            smsMessagesByThread: {
              ...s.smsMessagesByThread,
              [tid]: nextList,
            },
          };
        }),

      selectSmsThread: (threadId) =>
        set((s) => ({
          activeSmsThreadId: threadId,
          newSmsRecipient: null,
          smsThreads:
            threadId === null
              ? s.smsThreads
              : s.smsThreads.map((t) =>
                  t.threadId === threadId ? { ...t, unreadCount: 0 } : t,
                ),
        })),

      startNewSms: () =>
        set({
          activeSmsThreadId: null,
          newSmsRecipient: { address: "", contactName: null },
        }),

      openSmsForRecipient: (address, contactName = null) =>
        set((s) => {
          const clean = address.trim();
          const digits = clean.replace(/[^\d]/g, "");
          const existing = s.smsThreads.find((t) => {
            const tDigits = t.address.replace(/[^\d]/g, "");
            return (
              t.address === clean ||
              (digits.length >= 7 && (tDigits === digits || tDigits.endsWith(digits) || digits.endsWith(tDigits)))
            );
          });
          if (existing) {
            return {
              view: "messages",
              activeSmsThreadId: existing.threadId,
              newSmsRecipient: null,
              smsThreads: s.smsThreads.map((t) =>
                t.threadId === existing.threadId ? { ...t, unreadCount: 0 } : t,
              ),
            };
          }
          return {
            view: "messages",
            activeSmsThreadId: null,
            newSmsRecipient: { address: clean, contactName: contactName ?? null },
          };
        }),

      setFileTransfers: (fileTransfers) => set({ fileTransfers }),
      upsertFileTransfer: (item) =>
        set((s) => {
          const exists = s.fileTransfers.some((t) => t.transferId === item.transferId);
          const next = exists
            ? s.fileTransfers.map((t) => (t.transferId === item.transferId ? item : t))
            : [item, ...s.fileTransfers].slice(0, 120);
          return { fileTransfers: next };
        }),
      setDownloadDir: (downloadDir) => set({ downloadDir }),

      toast: (kind, message) => {
        const id = ++toastSeq;
        set((s) => ({ toasts: [...s.toasts, { id, kind, message }].slice(-4) }));
        window.setTimeout(() => get().dismissToast(id), 3200);
      },
      dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    }),
    {
      name: "seam-ui",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      // Only history-like data and local preferences are persisted; live state comes from the backend.
      partialize: (s) => ({
        clipboard: s.clipboard,
        view: s.view,
        mirrorPrefs: s.mirrorPrefs,
        soundPrefs: s.soundPrefs,
        preferredCallSimId: s.preferredCallSimId,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppStore>;
        return {
          ...current,
          ...p,
          mirrorPrefs: { ...DEFAULT_MIRROR_PREFS, ...(p.mirrorPrefs ?? {}) },
          soundPrefs: { ...DEFAULT_SOUND_PREFS, ...(p.soundPrefs ?? {}) },
        };
      },
    },
  ),
);
