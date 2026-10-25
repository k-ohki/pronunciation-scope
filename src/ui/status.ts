import { on } from "../events";
import { $ } from "./dom";

export function initStatus(): void {
  on("status", ({ text, error }) => { const el = $("status"); el.textContent = text; el.className = error ? "err" : ""; });
}
