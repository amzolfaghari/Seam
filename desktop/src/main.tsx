import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "@fontsource/vazirmatn/400.css";
import "@fontsource/vazirmatn/500.css";
import "@fontsource/vazirmatn/600.css";
import "@fontsource/vazirmatn/700.css";
import "./index.css";
import { App } from "./App";
import { ToastOverlayApp } from "./toast/ToastOverlayApp";
import { inTauri } from "./lib/ipc";
import { applyPreferencesToDom, readCachedLanguage, readCachedTheme } from "./lib/theme";

function isToastWindow(): boolean {
  if (window.location.hash.startsWith("#/toast")) return true;
  if (inTauri()) {
    try {
      return getCurrentWindow().label === "toast-overlay";
    } catch {
      return false;
    }
  }
  return false;
}

applyPreferencesToDom(readCachedTheme(), readCachedLanguage());

const toastMode = isToastWindow();
if (toastMode) {
  document.documentElement.classList.add("toast-window");
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root mount element");

createRoot(root).render(
  <StrictMode>{toastMode ? <ToastOverlayApp /> : <App />}</StrictMode>,
);
