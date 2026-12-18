import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Titlebar } from "@/components/layout/Titlebar";
import { Sidebar } from "@/components/layout/Sidebar";
import { Toaster } from "@/components/common/Toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useBackendBridge } from "@/hooks/useBackendBridge";
import {
  readCachedLanguage,
  readCachedTheme,
  useSystemThemeSync,
} from "@/lib/theme";
import { useApp } from "@/store/app";
import { NotificationsView } from "@/views/NotificationsView";
import { ClipboardView } from "@/views/ClipboardView";
import { PairingView } from "@/views/PairingView";
import { ScreenMirrorView } from "@/views/ScreenMirrorView";
import { CallsView } from "@/views/CallsView";
import { ContactsView } from "@/views/ContactsView";
import { MessagesView } from "@/views/MessagesView";
import { FilesView } from "@/views/FilesView";
import { SettingsView } from "@/views/SettingsView";

export function App() {
  useBackendBridge();
  const view = useApp((s) => s.view);
  const setView = useApp((s) => s.setView);
  const themeMode = useApp((s) => s.settings?.theme ?? readCachedTheme());
  const language = useApp((s) => s.settings?.language ?? readCachedLanguage());

  useSystemThemeSync(themeMode, language);

  // Clean keyboard navigation matching sidebar order: 1–8 and , for Settings
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const typing =
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable);
      if (typing) return;

      if (e.key === "1") setView("pairing");
      else if (e.key === "2") setView("calls");
      else if (e.key === "3") setView("contacts");
      else if (e.key === "4") setView("messages");
      else if (e.key === "5") setView("files");
      else if (e.key === "6") setView("mirror");
      else if (e.key === "7") setView("notifications");
      else if (e.key === "8") setView("clipboard");
      else if (e.key === ",") setView("settings");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setView]);

  return (
    <TooltipProvider delayDuration={240}>
      <div className="flex h-screen w-screen flex-col overflow-hidden rounded-none border border-[var(--border-window)] bg-canvas text-fg">
        <Titlebar />

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <Sidebar />

          <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-canvas">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={view}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                className="flex h-full min-h-0 flex-1 flex-col"
              >
                {view === "pairing" && <PairingView />}
                {view === "calls" && <CallsView />}
                {view === "contacts" && <ContactsView />}
                {view === "messages" && <MessagesView />}
                {view === "files" && <FilesView />}
                {view === "mirror" && <ScreenMirrorView />}
                {view === "notifications" && <NotificationsView />}
                {view === "clipboard" && <ClipboardView />}
                {view === "settings" && <SettingsView />}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        <Toaster />
      </div>
    </TooltipProvider>
  );
}

export default App;
