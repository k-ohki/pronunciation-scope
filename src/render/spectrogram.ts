import { HOP_SEC, IMG_H } from "../dsp/constants";
import type { Take } from "../dsp/take";
import { state, playheadSec } from "../state";
import { COL, MONO, UI_FONT, fit } from "./canvas";
import { hzToFrac, spectrogramImage } from "./heatmap";
import { devColor, timeline, type Timeline } from "./timeline";

/** スペクトログラム / ピッチ共通の余白 */
export const M = { l: 40, r: 12, t: 8, b: 20 };
/** ずれの帯の高さ */
const BAND = 12;
const GAP = 8;

export function drawPlayhead(g: CanvasRenderingContext2D, t: Take | null, tx: (s: number) => number, top: number, ph: number): void {
  const s = playheadSec(t); if (s === null) return;
  g.fillStyle = "rgba(255,255,255,.85)"; g.fillRect(tx(s) - 0.75, top, 1.5, ph);
}

interface Lane { y: number; h: number }

function freqTicks(g: CanvasRenderingContext2D, lane: Lane, pw: number) {
  const fy = (f: number) => lane.y + (1 - hzToFrac(f, state.axis)) * lane.h;
  const ticks = state.axis === "lin" ? [1000, 2000, 3000, 4000, 6000] : [200, 500, 1000, 2000, 4000];
  g.font = MONO; g.textAlign = "right"; g.textBaseline = "middle";
  for (const f of ticks) {
    const y = fy(f);
    g.fillStyle = "rgba(255,255,255,.07)"; g.fillRect(M.l, y, pw, 1);
    g.fillStyle = COL.muted; g.fillText(f >= 1000 ? (f / 1000) + "k" : String(f), M.l - 6, y);
  }
}

/** 1 本分のスペクトログラム。x0Frame = 画面の左端に来るフレーム番号 (負なら右へずらす) */
function drawImageLane(g: CanvasRenderingContext2D, t: Take, lane: Lane, fx: (i: number) => number, from: number) {
  const img = spectrogramImage(t), n = t.frames.length;
  const s0 = Math.max(0, from);
  if (n <= s0) return;
  const x0 = fx(s0), x1 = fx(n);
  g.imageSmoothingEnabled = true;
  g.drawImage(img, s0, 0, n - s0, IMG_H, x0, lane.y, x1 - x0, lane.h);
}

const FCOL = () => [COL.f1, COL.f2, COL.f3];

function dots(g: CanvasRenderingContext2D, t: Take, lane: Lane, fx: (i: number) => number, from: number, r = 1.2) {
  const fy = (f: number) => lane.y + (1 - hzToFrac(f, state.axis)) * lane.h, cols = FCOL();
  for (let j = 0; j < 3; j++) {
    g.fillStyle = cols[j];
    for (let i = Math.max(0, from); i < t.frames.length; i++) {
      const F = t.frames[i].F; if (!F || !F[j]) continue;
      g.fillRect(fx(i) - r, fy(F[j]) - r, 2 * r, 2 * r);
    }
  }
}

/** あなたの段に、時間合わせしたお手本のフォルマントを太い半透明の帯で重ねる */
function ghost(g: CanvasRenderingContext2D, tl: Timeline, lane: Lane, fx: (i: number) => number) {
  const { you, model } = tl; if (!you || !model) return;
  const fy = (f: number) => lane.y + (1 - hzToFrac(f, state.axis)) * lane.h, cols = FCOL();
  g.save(); g.beginPath(); g.rect(M.l, lane.y, 1e5, lane.h); g.clip();
  g.lineCap = "round"; g.lineJoin = "round";
  for (let k = 0; k < 3; k++) {
    g.strokeStyle = cols[k]; g.globalAlpha = 0.2; g.lineWidth = 9;
    g.beginPath(); let on = false;
    for (let i = Math.max(0, tl.shift); i < you.frames.length; i++) {
      const j = tl.mapTo(i), F = j >= 0 ? model.frames[j]?.F : null;
      if (!F || !F[k]) { on = false; continue; }
      const x = fx(i), y = fy(F[k]);
      if (on) g.lineTo(x, y); else g.moveTo(x, y);
      on = true;
    }
    g.stroke();
  }
  g.restore();
}

function label(g: CanvasRenderingContext2D, text: string, color: string, lane: Lane, extra = "") {
  g.font = `700 12px ${UI_FONT}`; g.textAlign = "left"; g.textBaseline = "top";
  const w = g.measureText(text + extra).width;
  g.fillStyle = "rgba(5,6,10,.7)"; g.fillRect(M.l + 4, lane.y + 4, w + 12, 20);
  g.fillStyle = color; g.fillText(text + extra, M.l + 10, lane.y + 7);
}

function empty(g: CanvasRenderingContext2D, lane: Lane, pw: number, text: string) {
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = COL.muted; g.font = `13px ${UI_FONT}`;
  g.fillText(text, M.l + pw / 2, lane.y + lane.h / 2);
}

/**
 * 上段: お手本、下段: あなた (録音中はリアルタイム)。同じ時間軸に、話し始めをそろえて並べる。
 * 下段にはお手本のフォルマントを重ね、その下の帯でずれの大きさを色で示す。
 */
export function drawSpec(cv: HTMLCanvasElement): void {
  const { g, w, h } = fit(cv); g.fillStyle = "#05060a"; g.fillRect(0, 0, w, h);
  const pw = w - M.l - M.r, inner = h - M.t - M.b - GAP - BAND - 4;
  const top: Lane = { y: M.t, h: Math.round(inner * 0.45) };
  const bot: Lane = { y: top.y + top.h + GAP, h: inner - top.h };
  const bandY = bot.y + bot.h + 4;
  const tl = timeline();
  const sx = (s: number) => M.l + s / tl.span * pw;
  const mx = (i: number) => sx(i * HOP_SEC), yx = (i: number) => sx((i - tl.shift) * HOP_SEC);

  freqTicks(g, top, pw); freqTicks(g, bot, pw);
  const recModel = !!state.live && state.liveSlot === "model", recYou = !!state.live && state.liveSlot === "you";

  // お手本
  if (tl.model && tl.model.frames.length) {
    drawImageLane(g, tl.model, top, mx, 0);
    if (state.showF) dots(g, tl.model, top, mx, 0);
    if (tl.guide >= 0) { // 録音中、あなたが今お手本のどこを言っているか
      const x = mx(tl.guide);
      g.fillStyle = "rgba(255,181,71,.18)"; g.fillRect(x - 6, top.y, 12, top.h);
      g.fillStyle = COL.you; g.fillRect(x - 1, top.y, 2, top.h);
    }
  } else empty(g, top, pw, "お手本がありません（合成音声を録る・ファイル・自分の録音から用意）");
  label(g, "お手本", COL.model, top, recModel ? "  ● 録音中" : state.modelLabel ? `  ${state.modelLabel}` : "");

  // あなた
  if (tl.you && tl.you.frames.length) {
    drawImageLane(g, tl.you, bot, yx, tl.shift);
    if (state.showF) { ghost(g, tl, bot, yx); dots(g, tl.you, bot, yx, tl.shift, 1.4); }
    // ずれの帯
    for (let i = Math.max(0, tl.shift); i < tl.you.frames.length; i++) {
      const d = tl.devAt(i); if (Number.isNaN(d)) continue;
      const x0 = yx(i), x1 = yx(i + 1);
      g.fillStyle = devColor(d); g.fillRect(x0, bandY, Math.max(1, x1 - x0 + 0.5), BAND - 2);
    }
    if (recYou) { const x = yx(tl.you.frames.length); g.fillStyle = "rgba(255,90,95,.9)"; g.fillRect(x - 1, bot.y, 2, bot.h); }
  } else empty(g, bot, pw, recYou ? "話してください…" : "Space で録音、Enter でお手本を聞いてからまねる");
  label(g, "あなた", COL.you, bot, recYou ? "  ● 録音中" : "");
  g.fillStyle = "rgba(255,255,255,.05)"; g.fillRect(M.l, bandY, pw, BAND - 2);
  g.font = `10px ${UI_FONT}`; g.textAlign = "right"; g.textBaseline = "middle"; g.fillStyle = COL.muted;
  g.fillText("ずれ", M.l - 6, bandY + BAND / 2 - 1);

  // 時間軸
  g.font = MONO; g.textAlign = "center"; g.textBaseline = "top";
  const step = tl.span > 5 ? 1 : 0.5;
  for (let s = 0; s <= tl.span + 1e-6; s += step) { const x = sx(s); g.fillStyle = COL.muted; g.fillText(s.toFixed(step < 1 ? 1 : 0) + "s", Math.min(w - 14, Math.max(M.l + 10, x)), h - M.b + 4); }
  g.save(); g.translate(11, M.t + inner / 2); g.rotate(-Math.PI / 2); g.textAlign = "center"; g.fillStyle = COL.muted; g.font = MONO; g.fillText("Hz", 0, 0); g.restore();

  // 再生位置
  drawPlayhead(g, tl.model, s => sx(s), top.y, top.h);
  if (tl.you) drawPlayhead(g, tl.you, s => sx(s - tl.shift * HOP_SEC), bot.y, bot.h);
}
