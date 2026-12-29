import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../src/styles.css";
import { App } from "./App.tsx";
import "./gallery.css";

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
