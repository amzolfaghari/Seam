import { useEffect, useState, type ReactNode } from "react";
import { Check, Languages, Monitor, Moon, Play, Save, Sun, Volume2 } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useI18n } from "@/i18n/useI18n";
import { api } from "@/lib/ipc";
import {
  playAppNotificationSound,
  playSmsChime,
  previewCallRingtone,
} from "@/lib/soundEngine";
import {
  applyPreferencesToDom,
  type AppLanguage,
  type ThemeMode,
} from "@/lib/theme";
import {
  DEFAULT_SETTINGS,
  type NotificationStyle,
  type PhoneClipboardMode,
  type Settings,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { useApp } from "@/store/app";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2.5">
      <h2 className="px-1 text-[11.5px] font-medium tracking-[0.06em] text-subtle uppercase">
        {title}
      </h2>
      <div className="card-surface divide-y divide-line rounded-2xl">{children}</div>
    </section>
  );
}

function SettingRow({
  title,
  description,
  control,
}: {
  title: string;
  description: string;
  control: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] font-medium text-fg">{title}</div>
        <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{description}</p>
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

export function SettingsView() {
  const { t, fmt, err } = useI18n();
  const settings = useApp((s) => s.settings) ?? DEFAULT_SETTINGS;
  const setSettings = useApp((s) => s.setSettings);
  const soundPrefs = useApp((s) => s.soundPrefs);
  const updateSoundPrefs = useApp((s) => s.updateSoundPrefs);
  const toast = useApp((s) => s.toast);

  const [deviceName, setDeviceName] = useState(settings.deviceName);
  const [portInput, setPortInput] = useState(String(settings.port));
  const [savingNet, setSavingNet] = useState(false);

  useEffect(() => {
    setDeviceName(settings.deviceName);
    setPortInput(String(settings.port));
  }, [settings.deviceName, settings.port]);

  const persist = async (patch: Partial<Settings>, announce?: string) => {
    const next: Settings = { ...settings, ...patch };
    setSettings(next);
    if (patch.theme !== undefined || patch.language !== undefined) {
      applyPreferencesToDom(next.theme, next.language);
    }
    try {
      const saved = await api.updateSettings(next);
      setSettings(saved);
      if (announce) toast("success", announce);
    } catch (e) {
      toast("error", err(e));
    }
  };

  const parsedPort = Number(portInput);
  const portValid = Number.isInteger(parsedPort) && parsedPort >= 1024 && parsedPort <= 65535;
  const netDirty =
    deviceName.trim() !== settings.deviceName || (portValid && parsedPort !== settings.port);

  const saveNetwork = async () => {
    if (!portValid) {
      toast("error", t.settings.portError);
      return;
    }
    setSavingNet(true);
    await persist(
      { deviceName: deviceName.trim() || DEFAULT_SETTINGS.deviceName, port: parsedPort },
      t.settings.networkSavedToast,
    );
    setSavingNet(false);
  };

  const themeOptions: Array<{ id: ThemeMode; label: string; icon: typeof Moon }> = [
    { id: "dark", label: t.settings.themeOptions.dark, icon: Moon },
    { id: "light", label: t.settings.themeOptions.light, icon: Sun },
    { id: "system", label: t.settings.themeOptions.system, icon: Monitor },
  ];

  const languageOptions: Array<{ id: AppLanguage; label: string }> = [
    { id: "en", label: t.settings.languageOptions.en },
    { id: "fa", label: t.settings.languageOptions.fa },
  ];

  return (
    <div className="flex h-full flex-col">
      <PageHeader title={t.settings.title} description={t.settings.description} />

      <div className="flex-1 overflow-y-auto px-8 py-6">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-7 pb-8">
          <Section title={t.settings.sections.appearance}>
            <SettingRow
              title={t.settings.themeTitle}
              description={t.settings.themeDesc}
              control={
                <div className="inline-flex rounded-lg border border-line bg-canvas p-0.5">
                  {themeOptions.map((opt) => {
                    const active = (settings.theme ?? "dark") === opt.id;
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => void persist({ theme: opt.id })}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors",
                          active
                            ? "border border-line-strong bg-surface text-fg shadow-xs"
                            : "text-muted hover:text-fg",
                        )}
                      >
                        <Icon className="size-3.5" />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              }
            />
            <SettingRow
              title={t.settings.languageTitle}
              description={t.settings.languageDesc}
              control={
                <div className="inline-flex items-center rounded-lg border border-line bg-canvas p-0.5">
                  <Languages className="mx-1.5 size-3.5 text-subtle" />
                  {languageOptions.map((opt) => {
                    const active = (settings.language ?? "en") === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => void persist({ language: opt.id })}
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
              }
            />
          </Section>

          <Section title={t.settings.sections.device}>
            <SettingRow
              title={t.settings.deviceNameTitle}
              description={t.settings.deviceNameDesc}
              control={
                <Input
                  dir="auto"
                  value={deviceName}
                  maxLength={48}
                  onChange={(e) => setDeviceName(e.target.value)}
                  className="w-56"
                />
              }
            />
            <SettingRow
              title={t.settings.portTitle}
              description={t.settings.portDesc}
              control={
                <div className="flex items-center gap-2">
                  <Input
                    dir="ltr"
                    value={portInput}
                    inputMode="numeric"
                    onChange={(e) => setPortInput(e.target.value.replace(/[^\d]/g, ""))}
                    className="bidi-ltr w-28 font-mono tabular"
                  />
                  <Button
                    size="md"
                    variant={netDirty ? "primary" : "secondary"}
                    disabled={!netDirty || !portValid || savingNet}
                    onClick={() => void saveNetwork()}
                  >
                    {netDirty ? <Save /> : <Check />}
                    {netDirty ? t.settings.applyBtn : t.settings.savedBtn}
                  </Button>
                </div>
              }
            />
          </Section>

          <Section title={t.settings.sections.notifications}>
            <SettingRow
              title={t.settings.autoOtpTitle}
              description={t.settings.autoOtpDesc}
              control={
                <Switch
                  checked={settings.autoOtp}
                  onCheckedChange={(v) => void persist({ autoOtp: v })}
                />
              }
            />
            <SettingRow
              title={t.settings.popupsTitle}
              description={t.settings.popupsDesc}
              control={
                <Switch
                  checked={settings.nativeNotifications}
                  onCheckedChange={(v) => void persist({ nativeNotifications: v })}
                />
              }
            />
            <SettingRow
              title={t.settings.styleTitle}
              description={t.settings.styleDesc}
              control={
                <div className="inline-flex rounded-lg border border-line bg-canvas p-0.5">
                  {(
                    [
                      { id: "custom", label: t.settings.styleCustom },
                      { id: "native", label: t.settings.styleNative },
                    ] as Array<{ id: NotificationStyle; label: string }>
                  ).map((opt) => {
                    const active = (settings.notificationStyle ?? "custom") === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={!settings.nativeNotifications}
                        onClick={() => void persist({ notificationStyle: opt.id })}
                        className={cn(
                          "rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors disabled:opacity-40",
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
              }
            />
            <SettingRow
              title={t.settings.timerTitle}
              description={t.settings.timerDesc}
              control={
                <div className="inline-flex rounded-lg border border-line bg-canvas p-0.5">
                  {[3, 5, 8, 12].map((secs) => {
                    const active = (settings.toastDurationSecs ?? 5) === secs;
                    return (
                      <button
                        key={secs}
                        type="button"
                        disabled={
                          !settings.nativeNotifications ||
                          (settings.notificationStyle ?? "custom") !== "custom"
                        }
                        onClick={() => void persist({ toastDurationSecs: secs })}
                        className={cn(
                          "rounded-md px-2.5 py-1 font-mono text-[12px] font-medium tabular transition-colors disabled:opacity-40",
                          active
                            ? "border border-line-strong bg-surface text-fg shadow-xs"
                            : "text-muted hover:text-fg",
                        )}
                      >
                        {fmt(t.settings.secondsUnit, { secs })}
                      </button>
                    );
                  })}
                </div>
              }
            />
          </Section>

          <Section title={t.settings.sections.sounds}>
            <SettingRow
              title={t.settings.masterSoundTitle}
              description={t.settings.masterSoundDesc}
              control={
                <Switch
                  checked={soundPrefs.enabled}
                  onCheckedChange={(v) => updateSoundPrefs({ enabled: v })}
                />
              }
            />
            <SettingRow
              title={t.settings.volumeTitle}
              description={t.settings.volumeDesc}
              control={
                <div className="flex items-center gap-3">
                  <Volume2 className="size-4 text-subtle" />
                  <input
                    dir="ltr"
                    type="range"
                    min={0}
                    max={100}
                    disabled={!soundPrefs.enabled}
                    value={soundPrefs.volume}
                    onChange={(e) => updateSoundPrefs({ volume: Number(e.target.value) })}
                    className="h-1.5 w-32 cursor-pointer accent-[var(--accent-primary)] disabled:cursor-not-allowed disabled:opacity-40"
                  />
                  <span dir="ltr" className="bidi-ltr w-10 text-end font-mono text-[12px] text-muted tabular">
                    {soundPrefs.volume}%
                  </span>
                </div>
              }
            />
            <SettingRow
              title={t.settings.ringtoneTitle}
              description={t.settings.ringtoneDesc}
              control={
                <div className="flex items-center gap-3">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!soundPrefs.enabled}
                    onClick={() => previewCallRingtone(soundPrefs.volume)}
                  >
                    <Play className="size-3.5" />
                    {t.settings.previewBtn}
                  </Button>
                  <Switch
                    checked={soundPrefs.callRingtone}
                    disabled={!soundPrefs.enabled}
                    onCheckedChange={(v) => updateSoundPrefs({ callRingtone: v })}
                  />
                </div>
              }
            />
            <SettingRow
              title={t.settings.smsSoundTitle}
              description={t.settings.smsSoundDesc}
              control={
                <div className="flex items-center gap-3">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!soundPrefs.enabled}
                    onClick={() => playSmsChime(soundPrefs.volume)}
                  >
                    <Play className="size-3.5" />
                    {t.settings.previewBtn}
                  </Button>
                  <Switch
                    checked={soundPrefs.smsSound}
                    disabled={!soundPrefs.enabled}
                    onCheckedChange={(v) => updateSoundPrefs({ smsSound: v })}
                  />
                </div>
              }
            />
            <SettingRow
              title={t.settings.appSoundTitle}
              description={t.settings.appSoundDesc}
              control={
                <div className="flex items-center gap-3">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!soundPrefs.enabled}
                    onClick={() => playAppNotificationSound(soundPrefs.volume)}
                  >
                    <Play className="size-3.5" />
                    {t.settings.previewBtn}
                  </Button>
                  <Switch
                    checked={soundPrefs.appSound}
                    disabled={!soundPrefs.enabled}
                    onCheckedChange={(v) => updateSoundPrefs({ appSound: v })}
                  />
                </div>
              }
            />
          </Section>

          <Section title={t.settings.sections.clipboard}>
            <SettingRow
              title={t.settings.clipSyncTitle}
              description={t.settings.clipSyncDesc}
              control={
                <Switch
                  checked={settings.clipboardSync}
                  onCheckedChange={(v) => void persist({ clipboardSync: v })}
                />
              }
            />
            <SettingRow
              title={t.settings.clipModeTitle}
              description={t.settings.clipModeDesc}
              control={
                <div className="inline-flex rounded-lg border border-line bg-canvas p-0.5">
                  {(
                    [
                      { id: "ask", label: t.settings.clipModeAsk },
                      { id: "auto", label: t.settings.clipModeAuto },
                    ] as Array<{ id: PhoneClipboardMode; label: string }>
                  ).map((opt) => {
                    const active = (settings.phoneClipboardMode ?? "ask") === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => void persist({ phoneClipboardMode: opt.id })}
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
              }
            />
            <SettingRow
              title={t.settings.trayTitle}
              description={t.settings.trayDesc}
              control={
                <Switch
                  checked={settings.minimizeToTray}
                  onCheckedChange={(v) => void persist({ minimizeToTray: v })}
                />
              }
            />
          </Section>
        </div>
      </div>
    </div>
  );
}
