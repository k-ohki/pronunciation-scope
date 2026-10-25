import { HOP_SEC } from "../dsp/constants";
import { state, currentTake } from "../state";
import { COL, MONO, UI_FONT, fit } from "./canvas";
import { M, drawPlayhead } from "./spectrogram";

export function drawPitch(cv: HTMLCanvasElement): void {
  const { g, w, h } = fit(cv); g.fillStyle = "#07090e"; g.fillRect(0, 0, w, h);
  const pw = w - M.l - M.r, top = 6, ph = h - 14, t = currentTake();
  const span = Math.max(2.5, t ? t.frames.length * HOP_SEC : 2.5), tx = (s: number) => M.l + s / span * pw;
  const lo = 70, hi = 450, py = (f: number) => top + (1 - Math.log(f / lo) / Math.log(hi / lo)) * ph;
  g.font = MONO; g.textAlign = "right"; g.textBaseline = "middle";
  for (const f of [100, 200, 300]) { const y = py(f); g.fillStyle = "rgba(255,255,255,.07)"; g.fillRect(M.l, y, pw, 1); g.fillStyle = COL.muted; g.fillText(String(f), M.l - 6, y); }
  g.textAlign = "left"; g.textBaseline = "top"; g.fillStyle = COL.muted; g.font = `11px ${UI_FONT}`; g.fillText("音の高さ（Hz）", M.l + 8, top);
  if (!t) return;
  g.strokeStyle = state.sel === "you" ? COL.you : COL.model; g.lineWidth = 2; g.lineJoin = "round"; g.beginPath();
  let on = false;
  t.frames.forEach((f, i) => {
    if (!f.f0) { on = false; return; }
    const x = tx(i * HOP_SEC), y = py(Math.min(hi, Math.max(lo, f.f0)));
    if (on) g.lineTo(x, y); else g.moveTo(x, y);
    on = true;
  });
  g.stroke();
  drawPlayhead(g, t, tx, top, ph);
}
