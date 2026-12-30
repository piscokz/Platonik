import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import "./styles/controls.css";
import "./styles/app.css";
import { App } from "./App";

// Conditional polyfill for <input type="checkbox" switch> (per Modern Web Guidance)
if (!("switch" in HTMLInputElement.prototype)) {
  document.documentElement.classList.add("no-native-switch");
  void import("input-switch-polyfill");
}

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
