import { useCallback, useEffect, useMemo, useState } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bluetooth,
  ExternalLink,
  File,
  FileArchive,
  FileText,
  Film,
  FolderCog,
  FolderOpen,
  Image as ImageIcon,
  Music,
  Send,
  Smartphone,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { useNow } from "@/hooks/useNow";
import { useI18n } from "@/i18n/useI18n";
import { api, inTauri } from "@/lib/ipc";
import type { FileTransferItem, TransferStatus } from "@/lib/types";
import { cn, formatBytes, formatCallDuration, timeAgo } from "@/lib/utils";
import { useApp } from "@/store/app";

type HistoryFilter = "all" | "received" | "sent";

function FileTypeGlyph({ name, mime }: { name: string; mime: string }) {
  const lower = name.toLowerCase();
  if (lower.endsWith(".apk")) return <Smartphone className="size-4 text-ok" />;
  if (mime.startsWith("image/") || /\.(png|jpe?g|webp|gif|heic|svg)$/.test(lower)) {
    return <ImageIcon className="size-4 text-accent" />;
  }
  if (mime.startsWith("video/") || /\.(mp4|mkv|webm|mov|avi)$/.test(lower)) {
    return <Film className="size-4 text-[var(--transport-auto-fg)]" />;
  }
  if (mime.startsWith("audio/") || /\.(mp3|m4a|wav|ogg|flac)$/.test(lower)) {
    return <Music className="size-4 text-ok" />;
  }
  if (/\.(zip|rar|7z|tar|gz|tgz|xz)$/.test(lower)) {
    return <FileArchive className="size-4 text-warn" />;
  }
  if (
    mime.startsWith("text/") ||
    lower.endsWith(".pdf") ||
    /\.(docx?|md|txt|json|csv)$/.test(lower)
  ) {
    return <FileText className="size-4 text-fg" />;
  }
  return <File className="size-4 text-muted" />;
}

export function FilesView() {
  const { lang, t, fmt, err } = useI18n();
  const connection = useApp((s) => s.connection);
  const fileTransfers = useApp((s) => s.fileTransfers);
  const setFileTransfers = useApp((s) => s.setFileTransfers);
  const downloadDir = useApp((s) => s.downloadDir);
  const setDownloadDir = useApp((s) => s.setDownloadDir);
  const setView = useApp((s) => s.setView);
  const toast = useApp((s) => s.toast);

  const [isDragging, setIsDragging] = useState(false);
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [picking, setPicking] = useState(false);

  const now = useNow(30_000);
  const isBluetooth = connection.connected && connection.activeTransport === "bluetooth";
  const canTransfer = connection.connected && !isBluetooth;

  const statusBadge = (status: TransferStatus) => {
    switch (status) {
      case "completed":
        return <Badge variant="ok">{t.files.status.completed}</Badge>;
      case "failed":
        return <Badge variant="danger">{t.files.status.failed}</Badge>;
      case "cancelled":
        return <Badge variant="neutral">{t.files.status.cancelled}</Badge>;
      case "transferring":
        return <Badge variant="accent">{t.files.status.transferring}</Badge>;
      case "queued":
        return <Badge variant="neutral">{t.files.status.queued}</Badge>;
    }
  };

  const handleSendPaths = useCallback(
    async (paths: string[]) => {
      if (paths.length === 0) return;
      if (!connection.connected) {
        toast("error", t.files.connectFirst);
        return;
      }
      if (isBluetooth) {
        toast("error", t.files.needWifiOrUsb);
        return;
      }
      try {
        await api.files.sendFiles(paths);
      } catch (e) {
        toast("error", err(e));
      }
    },
    [connection.connected, err, isBluetooth, t.files.connectFirst, t.files.needWifiOrUsb, toast],
  );

  useEffect(() => {
    void api.files.list().then(setFileTransfers).catch(() => {});
  }, [setFileTransfers]);

  useEffect(() => {
    if (!inTauri()) return;
    let active = true;
    const unlistenPromise = getCurrentWebview().onDragDropEvent((event) => {
      if (!active) return;
      const ev = event.payload;
      if (ev.type === "enter" || ev.type === "over") {
        setIsDragging(true);
      } else if (ev.type === "leave") {
        setIsDragging(false);
      } else if (ev.type === "drop") {
        setIsDragging(false);
        void handleSendPaths(ev.paths);
      }
    });

    return () => {
      active = false;
      setIsDragging(false);
      void unlistenPromise.then((un) => un());
    };
  }, [handleSendPaths]);

  const handlePickFiles = async () => {
    setPicking(true);
    try {
      const paths = await api.files.pickFiles();
      if (paths.length > 0) {
        await handleSendPaths(paths);
      }
    } catch (e) {
      toast("error", err(e));
    } finally {
      setPicking(false);
    }
  };

  const handleChangeFolder = async () => {
    try {
      const chosen = await api.files.pickFolder();
      if (!chosen) return;
      const saved = await api.files.setDownloadDir(chosen);
      setDownloadDir(saved);
      toast("success", fmt(t.files.folderUpdated, { path: saved }));
    } catch (e) {
      toast("error", err(e));
    }
  };

  const handleOpenFolder = async () => {
    if (!downloadDir) return;
    try {
      await api.files.openFile(downloadDir);
    } catch (e) {
      toast("error", err(e));
    }
  };

  const handleClearHistory = async () => {
    try {
      const remaining = await api.files.clearHistory();
      setFileTransfers(remaining);
    } catch (e) {
      toast("error", err(e));
    }
  };

  const activeTransfers = useMemo(
    () => fileTransfers.filter((tr) => tr.status === "queued" || tr.status === "transferring"),
    [fileTransfers],
  );

  const historyTransfers = useMemo(() => {
    return fileTransfers.filter((tr) => {
      if (tr.status === "queued" || tr.status === "transferring") return false;
      if (filter === "received") return tr.direction === "phone_to_pc";
      if (filter === "sent") return tr.direction === "pc_to_phone";
      return true;
    });
  }, [fileTransfers, filter]);

  const deviceLabel = connection.device?.name ?? t.common.phone;

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title={t.files.title}
        description={t.files.description}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {downloadDir && (
              <div className="card-surface inline-flex h-8 max-w-[320px] items-center gap-1.5 rounded-lg ps-2.5 pe-1 text-[11.5px] text-muted">
                <FolderOpen className="size-3.5 shrink-0 text-accent" />
                <Tooltip content={downloadDir}>
                  <span dir="ltr" className="bidi-ltr truncate font-mono text-[11px] text-fg">
                    {downloadDir}
                  </span>
                </Tooltip>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => void handleOpenFolder()}
                >
                  {t.common.openFolder}
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="size-6"
                  title={t.files.changeFolderTooltip}
                  onClick={() => void handleChangeFolder()}
                >
                  <FolderCog className="size-3.5" />
                </Button>
              </div>
            )}

            <Button
              variant="primary"
              size="sm"
              disabled={!canTransfer || picking}
              onClick={() => void handlePickFiles()}
            >
              <Send />
              {picking ? t.files.openingPicker : t.files.sendFiles}
            </Button>
          </div>
        }
      />

      <div className="flex-1 overflow-y-auto px-8 py-6">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 pb-8">
          {isBluetooth && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--transport-bt-border)] bg-[var(--transport-bt-soft)] px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[var(--transport-bt-border)] bg-surface text-[var(--transport-bt-fg)]">
                  <Bluetooth className="size-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[13.5px] font-medium text-fg">{t.files.bluetoothTitle}</div>
                  <p className="mt-0.5 text-[12px] text-muted">{t.files.bluetoothDesc}</p>
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setView("pairing")}>
                {t.files.switchModeBtn}
              </Button>
            </div>
          )}

          {/* Native Tauri Drag & Drop Zone */}
          <div
            onClick={() => canTransfer && void handlePickFiles()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && canTransfer) {
                e.preventDefault();
                void handlePickFiles();
              }
            }}
            className={cn(
              "group relative flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-9 text-center transition-colors",
              isDragging && canTransfer
                ? "cursor-pointer border-[var(--accent-primary)] bg-accent-soft"
                : canTransfer
                  ? "card-surface cursor-pointer border-line-strong hover:border-[var(--accent-primary)]/55"
                  : "cursor-not-allowed border-line bg-surface/50 opacity-65",
            )}
          >
            <div
              className={cn(
                "mb-3 flex size-12 items-center justify-center rounded-xl border transition-colors",
                isDragging && canTransfer
                  ? "border-[var(--accent-border)] bg-surface text-accent"
                  : "border-line-strong bg-elevated text-accent",
              )}
            >
              <UploadCloud className="size-5" />
            </div>

            <div className="text-[14px] font-medium text-fg">
              {isBluetooth
                ? t.files.dropTitleBt
                : isDragging
                  ? fmt(t.files.dropTitleRelease, { device: deviceLabel })
                  : connection.connected
                    ? fmt(t.files.dropTitleReady, { device: deviceLabel })
                    : t.files.dropTitleOffline}
            </div>
            <p className="mt-1 text-[12px] text-muted">{t.files.dropSubtitle}</p>
          </div>

          {/* Active Transfers */}
          {activeTransfers.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-medium tracking-[0.06em] text-subtle uppercase">
                  {fmt(t.files.activeTitle, { count: activeTransfers.length })}
                </span>
              </div>

              <div className="space-y-2.5">
                {activeTransfers.map((tr: FileTransferItem) => {
                  const pct =
                    tr.sizeBytes > 0
                      ? Math.min(100, Math.round((tr.bytesTransferred / tr.sizeBytes) * 100))
                      : 0;
                  const isPcToPhone = tr.direction === "pc_to_phone";
                  return (
                    <div
                      key={tr.transferId}
                      className="card-surface rounded-2xl border-line-strong p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-elevated">
                            <FileTypeGlyph name={tr.fileName} mime={tr.mimeType} />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span dir="auto" className="truncate text-[13.5px] font-medium text-fg">
                                {tr.fileName}
                              </span>
                              <Badge variant={isPcToPhone ? "accent" : "ok"}>
                                {isPcToPhone ? (
                                  <>
                                    <ArrowUpRight className="size-3" />
                                    {t.files.pcToPhone}
                                  </>
                                ) : (
                                  <>
                                    <ArrowDownLeft className="size-3" />
                                    {t.files.phoneToPc}
                                  </>
                                )}
                              </Badge>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
                              <span dir="ltr" className="bidi-ltr font-mono tabular">
                                {formatBytes(tr.bytesTransferred, lang)} /{" "}
                                {formatBytes(tr.sizeBytes, lang)}
                              </span>
                              {tr.bytesPerSec > 0 && (
                                <>
                                  <span className="text-subtle">·</span>
                                  <span dir="ltr" className="bidi-ltr font-mono text-fg tabular">
                                    {formatBytes(tr.bytesPerSec, lang)}/s
                                  </span>
                                </>
                              )}
                              {tr.etaSec !== null && tr.etaSec > 0 && (
                                <>
                                  <span className="text-subtle">·</span>
                                  <span>
                                    {fmt(t.files.etaLeft, {
                                      time: formatCallDuration(tr.etaSec),
                                    })}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <span dir="ltr" className="bidi-ltr font-mono text-[12px] font-semibold text-fg tabular">
                            {pct}%
                          </span>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t.files.cancelTransferAria}
                            title={t.files.cancelTransferAria}
                            onClick={() => void api.files.cancel(tr.transferId)}
                            className="text-muted hover:text-danger"
                          >
                            <X className="size-4" />
                          </Button>
                        </div>
                      </div>

                      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-progress-track)]">
                        <div
                          className={cn(
                            "h-full rounded-full transition-[width] duration-150",
                            isPcToPhone ? "bg-[var(--accent-primary)]" : "bg-[var(--ok-solid)]",
                          )}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Transfer History */}
          <section className="card-surface overflow-hidden rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
              <div className="inline-flex rounded-lg border border-line bg-canvas p-0.5">
                {(
                  [
                    { id: "all", label: t.files.filters.all },
                    { id: "received", label: t.files.filters.received },
                    { id: "sent", label: t.files.filters.sent },
                  ] as Array<{ id: HistoryFilter; label: string }>
                ).map((opt) => {
                  const active = filter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFilter(opt.id)}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors",
                        active
                          ? "border border-line-strong bg-surface text-fg shadow-xs"
                          : "text-muted hover:text-fg",
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {historyTransfers.length > 0 && (
                <Button variant="ghost" size="sm" onClick={() => void handleClearHistory()}>
                  <Trash2 />
                  {t.common.clearHistory}
                </Button>
              )}
            </div>

            <div className="divide-y divide-line">
              {historyTransfers.length === 0 ? (
                <EmptyState
                  icon={FolderOpen}
                  title={t.files.emptyTitle}
                  description={t.files.emptyDesc}
                />
              ) : (
                historyTransfers.map((item) => {
                  const isPcToPhone = item.direction === "pc_to_phone";
                  const canOpenLocal =
                    Boolean(item.savedPath) &&
                    (!isPcToPhone || item.status === "completed") &&
                    (item.status === "completed" || isPcToPhone);

                  return (
                    <div
                      key={item.transferId}
                      className="group flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-hover"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-elevated">
                          <FileTypeGlyph name={item.fileName} mime={item.mimeType} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span dir="auto" className="truncate text-[13px] font-medium text-fg">
                              {item.fileName}
                            </span>
                            {statusBadge(item.status)}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
                            <span dir="ltr" className="bidi-ltr font-mono tabular">
                              {formatBytes(item.sizeBytes, lang)}
                            </span>
                            <span className="text-subtle">·</span>
                            <span>{isPcToPhone ? t.files.pcToPhone : t.files.phoneToPc}</span>
                            <span className="text-subtle">·</span>
                            <span>{timeAgo(item.updatedAt, now, lang)}</span>
                            {item.error && item.status === "failed" && (
                              <>
                                <span className="text-subtle">·</span>
                                <span className="text-danger">{item.error}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5 opacity-85 transition-opacity group-hover:opacity-100">
                        {canOpenLocal && item.savedPath && (
                          <>
                            <Tooltip content={t.files.openFileTooltip}>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() =>
                                  item.savedPath &&
                                  void api.files
                                    .openFile(item.savedPath)
                                    .catch((e) => toast("error", err(e)))
                                }
                              >
                                <ExternalLink className="size-3.5" />
                                {t.common.open}
                              </Button>
                            </Tooltip>
                            <Tooltip content={t.files.showInFolderTooltip}>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={t.files.showInFolderTooltip}
                                onClick={() =>
                                  item.savedPath &&
                                  void api.files
                                    .revealInFolder(item.savedPath)
                                    .catch((e) => toast("error", err(e)))
                                }
                              >
                                <FolderOpen className="size-3.5" />
                              </Button>
                            </Tooltip>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
