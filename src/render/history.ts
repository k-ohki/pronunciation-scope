import type { Attempt } from "../store/history";
import { COL, MONO, UI_FONT, fit } from "./canvas";
import { devColor } from "./timeline";

const SHOW = 40;

/** 点数の推移。点 = 各回、線 = 直近 5 回の平均、点線 = 自己ベスト */
export function drawHistory(cv: HTMLCanvasElement, list: Attempt[]): void {
  const { g, w, h } = fit(cv);
  g.clearRect(0, 0, w, h);
  const m = { l: 28, r: 10, t: 10, b: 18 }, pw = w - m.l - m.r, ph = h - m.t - m.b;
  const y = (v: number) => m.t + (1 - v / 100) * ph;
  g.font = MONO; g.textAlign = "right"; g.textBaseline = "middle";
  for (const v of [0, 50, 80, 100]) {
    g.fillStyle = v === 80 ? "rgba(255,255,255,.12)" : "rgba(255,255,255,.05)"; g.fillRect(m.l, y(v), pw, 1);
    g.fillStyle = COL.muted; g.fillText(String(v), m.l - 5, y(v));
  }
  if (!list.length) {
    g.textAlign = "center"; g.font = `12px ${UI_FONT}`; g.fillStyle = COL.muted;
    g.fillText("録音するたびに点数がここに並びます", m.l + pw / 2, m.t + ph / 2);
    return;
  }
  const off = Math.max(0, list.length - SHOW), xs = list.slice(off), n = xs.length;
  const x = (i: number) => m.l + (n === 1 ? pw / 2 : i / (SHOW - 1) * pw);
  const best = Math.max(...list.map(a => a.total));
  g.setLineDash([3, 4]); g.strokeStyle = COL.model; g.globalAlpha = 0.6; g.lineWidth = 1;
  g.beginPath(); g.moveTo(m.l, y(best)); g.lineTo(m.l + pw, y(best)); g.stroke();
  g.setLineDash([]); g.globalAlpha = 1;
  g.font = `10px ${UI_FONT}`; g.textAlign = "right"; g.textBaseline = "bottom"; g.fillStyle = COL.model;
  g.fillText(`ベスト ${best}`, m.l + pw, y(best) - 2);
  // 直近 5 回の平均
  g.strokeStyle = COL.you; g.lineWidth = 2; g.lineJoin = "round"; g.beginPath();
  xs.forEach((_, i) => {
    const k = off + i, from = Math.max(0, k - 4), seg = list.slice(from, k + 1);
    const avg = seg.reduce((a, b) => a + b.total, 0) / seg.length;
    if (i) g.lineTo(x(i), y(avg)); else g.moveTo(x(i), y(avg));
  });
  g.stroke();
  xs.forEach((a, i) => {
    const last = i === n - 1;
    g.fillStyle = devColor(1 - a.total / 100);
    g.beginPath(); g.arc(x(i), y(a.total), last ? 4.5 : 2.6, 0, 7); g.fill();
    if (last) { g.strokeStyle = "#fff"; g.lineWidth = 1.5; g.stroke(); }
  });
  g.font = MONO; g.textAlign = "left"; g.textBaseline = "top"; g.fillStyle = COL.muted;
  g.fillText(`${list.length} 回`, m.l, h - m.b + 4);
}
