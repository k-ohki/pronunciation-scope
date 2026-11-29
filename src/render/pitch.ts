import { HOP_SEC } from "../dsp/constants";
import type { Take } from "../dsp/take";
import { COL, MONO, UI_FONT, fit } from "./canvas";
import { M, drawPlayhead } from "./spectrogram";
import { timeline } from "./timeline";

/** 声の高さ: お手本 (細い水色) とあなた (橙) を同じ時間軸に重ねる */
export function drawPitch(cv: HTMLCanvasElement): void {
  const { g, w, h } = fit(cv); g.fillStyle = "#07090e"; g.fillRect(0, 0, w, h);
  const pw = w - M.l - M.r, top = 6, ph = h - 14, tl = timeline();
  const sx = (s: number) => M.l + s / tl.span * pw;
  const lo = 70, hi = 450, py = (f: number) => top + (1 - Math.log(f / lo) / Math.log(hi / lo)) * ph;
  g.font = MONO; g.textAlign = "right"; g.textBaseline = "middle";
  for (const f of [100, 200, 300]) { const y = py(f); g.fillStyle = "rgba(255,255,255,.07)"; g.fillRect(M.l, y, pw, 1); g.fillStyle = COL.muted; g.fillText(String(f), M.l - 6, y); }
  g.textAlign = "left"; g.textBaseline = "top"; g.fillStyle = COL.muted; g.font = `11px ${UI_FONT}`; g.fillText("音の高さ（Hz）", M.l + 8, top);
  const line = (t: Take | null, shift: number, color: string, width: number) => {
    if (!t) return;
    g.strokeStyle = color; g.lineWidth = width; g.lineJoin = "round"; g.beginPath();
    let on = false;
    for (let i = Math.max(0, shift); i < t.frames.length; i++) {
      const f = t.frames[i];
      if (!f.f0) { on = false; continue; }
      const x = sx((i - shift) * HOP_SEC), y = py(Math.min(hi, Math.max(lo, f.f0)));
      if (on) g.lineTo(x, y); else g.moveTo(x, y);
      on = true;
    }
    g.stroke();
  };
  g.globalAlpha = 0.85; line(tl.model, 0, COL.model, 1.5); g.globalAlpha = 1;
  line(tl.you, tl.shift, COL.you, 2.2);
  drawPlayhead(g, tl.model, sx, top, ph);
  if (tl.you) drawPlayhead(g, tl.you, s => sx(s - tl.shift * HOP_SEC), top, ph);
}
