import { ITEMS } from "../content/items";
import { VOWELS, VKEY } from "../content/vowels";
import type { Take } from "../dsp/take";
import { state } from "../state";
import { COL, MONO, UI_FONT, fit } from "./canvas";

/** 母音マップ (F1 × F2)。点＝発音中のフォルマント、丸＝平均値 */
export function drawVowel(cv: HTMLCanvasElement): void {
  const { g, w, h } = fit(cv); g.fillStyle = COL.panel; g.fillRect(0, 0, w, h);
  const m = { l: 40, r: 12, t: 24, b: 30 }, pw = w - m.l - m.r, ph = h - m.t - m.b;
  const F2a = 3000, F2b = 700, F1a = 250, F1b = 1050;
  const X = (f2: number) => m.l + (F2a - f2) / (F2a - F2b) * pw, Y = (f1: number) => m.t + (f1 - F1a) / (F1b - F1a) * ph;
  g.strokeStyle = COL.line; g.lineWidth = 1; g.strokeRect(m.l, m.t, pw, ph);
  g.font = MONO; g.fillStyle = COL.muted;
  g.textAlign = "center"; g.textBaseline = "top";
  for (const f of [2500, 2000, 1500, 1000]) { const x = X(f); g.fillStyle = "rgba(255,255,255,.05)"; g.fillRect(x, m.t, 1, ph); g.fillStyle = COL.muted; g.fillText(String(f), x, m.t + ph + 4); }
  g.textAlign = "right"; g.textBaseline = "middle";
  for (const f of [400, 600, 800, 1000]) { const y = Y(f); g.fillStyle = "rgba(255,255,255,.05)"; g.fillRect(m.l, y, pw, 1); g.fillStyle = COL.muted; g.fillText(String(f), m.l - 5, y); }
  g.font = `11px ${UI_FONT}`; g.textAlign = "left"; g.textBaseline = "bottom"; g.fillStyle = COL.muted;
  g.fillText("← 舌が前   F2 (Hz)   舌が奥 →", m.l, m.t - 6);
  g.save(); g.translate(12, m.t + ph / 2); g.rotate(-Math.PI / 2); g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("F1 (Hz)  口が開く →", 0, 0); g.restore();
  const clip = () => { g.save(); g.beginPath(); g.rect(m.l, m.t, pw, ph); g.clip(); };
  // あなたの声をお手本の話者に合わせて伸縮して比べる (男女差などを補正)
  const scale = state.liveSlot === "you" && state.aligner ? state.aligner.scale : state.result?.scale ?? 1;
  const pathOf = (t: Take | null, color: string, sc: number, width: number) => {
    if (!t) return; clip();
    g.strokeStyle = color; g.lineWidth = width; g.lineJoin = "round"; g.lineCap = "round"; g.globalAlpha = 0.55;
    g.beginPath(); let prev: number[] | null = null;
    for (const f of t.frames) {
      // 途切れや、検出の飛び (隣のフレームから 25% 以上) では線をつながない
      if (!f.F) { prev = null; continue; }
      const x = X(f.F[1] * sc), y = Y(f.F[0] * sc);
      const jump = prev && (Math.abs(f.F[0] / prev[0] - 1) > 0.25 || Math.abs(f.F[1] / prev[1] - 1) > 0.25);
      if (prev && !jump) g.lineTo(x, y); else g.moveTo(x, y);
      prev = f.F;
    }
    g.stroke(); g.globalAlpha = 1;
    g.fillStyle = color;
    for (const f of t.frames) {
      if (!f.F) continue;
      g.globalAlpha = Math.min(1, 0.25 + f.rms / (t.maxRms || 1)) * 0.8;
      g.beginPath(); g.arc(X(f.F[1] * sc), Y(f.F[0] * sc), 2.2, 0, 7); g.fill();
    }
    g.globalAlpha = 1; g.restore();
  };
  pathOf(state.liveSlot === "model" && state.live ? state.live : state.model, COL.model, 1, 3);
  pathOf(state.liveSlot === "you" && state.live ? state.live : state.you, COL.you, scale, 2);
  if (state.live) {
    const sc = state.liveSlot === "you" ? scale : 1;
    for (let i = state.live.frames.length - 1; i >= Math.max(0, state.live.frames.length - 8); i--) {
      const f = state.live.frames[i];
      if (f.F) { clip(); g.strokeStyle = "#fff"; g.lineWidth = 2.5; g.beginPath(); g.arc(X(f.F[1] * sc), Y(f.F[0] * sc), 9, 0, 7); g.stroke(); g.restore(); break; }
    }
  }
  if (Math.abs(scale - 1) > 0.03) {
    g.font = `10px ${UI_FONT}`; g.textAlign = "right"; g.textBaseline = "bottom"; g.fillStyle = COL.muted;
    g.fillText(`あなたの声を ×${scale.toFixed(2)} で補正して表示`, m.l + pw - 4, m.t + ph - 4);
  }
  const V = VOWELS[state.voice], hl = ITEMS[state.item].vowels;
  for (const k in V) {
    const [f1, f2] = V[k], x = X(f2), y = Y(f1), on = hl.includes(k);
    g.beginPath(); g.arc(x, y, on ? 17 : 13, 0, 7); g.lineWidth = on ? 2 : 1; g.strokeStyle = on ? COL.fg : "rgba(255,255,255,.28)"; g.stroke();
    g.fillStyle = on ? COL.fg : "rgba(231,233,239,.6)"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = (on ? "700 17px " : "15px ") + '"Gentium Book Plus", Georgia, serif'; g.fillText(k, x, y);
    g.font = '10px "Gentium Book Plus", Georgia, serif'; g.fillStyle = on ? COL.fg : COL.muted; g.fillText(VKEY[k], x, y + (on ? 25 : 21));
  }
}
