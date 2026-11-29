import { HOP_SEC, IMG_H } from "../dsp/constants";
import { state, currentTake, playheadSec } from "../state";
import { COL, MONO, UI_FONT, fit } from "./canvas";
import { hzToFrac, spectrogramImage } from "./heatmap";
import type { Take } from "../dsp/take";

/** スペクトログラム / ピッチ共通の余白 */
export const M = { l: 40, r: 12, t: 8, b: 20 };

export function drawPlayhead(g: CanvasRenderingContext2D, t: Take | null, tx: (s: number) => number, top: number, ph: number): void {
  const s = playheadSec(t); if (s === null) return;
  g.fillStyle = "rgba(255,255,255,.85)"; g.fillRect(tx(s) - 0.75, top, 1.5, ph);
}

export function drawSpec(cv: HTMLCanvasElement): void {
  const { g, w, h } = fit(cv); g.fillStyle = "#05060a"; g.fillRect(0, 0, w, h);
  const pw = w - M.l - M.r, ph = h - M.t - M.b, t = currentTake();
  const span = Math.max(2.5, t ? t.frames.length * HOP_SEC : 2.5);
  const tx = (s: number) => M.l + s / span * pw, fy = (f: number) => M.t + (1 - hzToFrac(f, state.axis)) * ph;
  if (t && t.frames.length) {
    const img = spectrogramImage(t); g.imageSmoothingEnabled = true;
    const n = t.frames.length; g.drawImage(img, 0, 0, n, IMG_H, M.l, M.t, pw * (n * HOP_SEC) / span, ph);
    if (state.showF) {
      const cols = [COL.f1, COL.f2, COL.f3];
      for (let j = 0; j < 3; j++) {
        g.fillStyle = cols[j];
        for (let i = 0; i < n; i++) { const F = t.frames[i].F; if (!F || !F[j]) continue; g.fillRect(tx(i * HOP_SEC) - 1.2, fy(F[j]) - 1.2, 2.4, 2.4); }
      }
    }
  }
  g.font = MONO; g.textAlign = "right"; g.textBaseline = "middle";
  const ticks = state.axis === "lin" ? [1000,2000,3000,4000,5000,6000,7000] : [100,200,500,1000,2000,4000];
  for (const f of ticks) { const y = fy(f); g.fillStyle = "rgba(255,255,255,.07)"; g.fillRect(M.l, y, pw, 1); g.fillStyle = COL.muted; g.fillText(f >= 1000 ? (f / 1000) + "k" : String(f), M.l - 6, y); }
  g.save(); g.translate(11, M.t + ph / 2); g.rotate(-Math.PI / 2); g.textAlign = "center"; g.fillStyle = COL.muted; g.fillText("Hz", 0, 0); g.restore();
  g.textAlign = "center"; g.textBaseline = "top";
  const step = span > 5 ? 1 : 0.5;
  for (let s = 0; s <= span + 1e-6; s += step) { const x = tx(s); g.fillStyle = COL.muted; g.fillText(s.toFixed(step < 1 ? 1 : 0) + "s", Math.min(w - 14, Math.max(M.l + 10, x)), M.t + ph + 4); }
  if (!t || !t.frames.length) { g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = COL.muted; g.font = `13px ${UI_FONT}`; g.fillText(state.sel === "you" ? "録音ボタンを押して発音してください" : "お手本がありません", M.l + pw / 2, M.t + ph / 2); }
  g.textAlign = "left"; g.textBaseline = "top"; g.font = `600 12px ${UI_FONT}`;
  const recording = state.live && state.liveSlot === state.sel;
  g.fillStyle = state.sel === "you" ? COL.you : COL.model; g.fillText((state.sel === "you" ? "あなた" : "お手本") + (recording ? "  ● 録音中" : ""), M.l + 8, M.t + 6);
  drawPlayhead(g, t, tx, M.t, ph);
}
