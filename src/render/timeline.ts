import { HOP_SEC } from "../dsp/constants";
import type { Take } from "../dsp/take";
import { onsetIndex, takeFeats } from "../score/features";
import { state } from "../state";

/** 話し始めのフレーム (無ければ -1) */
export function onsetOf(t: Take | null): number {
  if (!t) return -1;
  return onsetIndex(takeFeats(t));
}

/** お手本とあなたを同じ時間軸に並べるための対応 */
export interface Timeline {
  model: Take | null;
  you: Take | null;
  /** あなたのフレーム i はお手本時間の (i - shift) フレーム目に置く */
  shift: number;
  /** 表示する長さ (秒) */
  span: number;
  /** あなたのフレーム → お手本のフレーム (-1 = 対応なし) */
  mapTo(i: number): number;
  /** あなたの各フレームのずれ 0..1 (NaN = 比べられない) */
  devAt(i: number): number;
  /** 録音中のお手本上の位置 (フレーム, -1 = なし) */
  guide: number;
}

export function timeline(): Timeline {
  const model = state.liveSlot === "model" && state.live ? state.live : state.model;
  const youLive = state.liveSlot === "you" ? state.live : null;
  const you = youLive ?? state.you;
  const mo = Math.max(0, onsetOf(model)), yo = onsetOf(you);
  const shift = you && yo >= 0 ? yo - mo : 0;
  const nm = model ? model.frames.length : 0, ny = you ? you.frames.length - shift : 0;
  const span = Math.max(2.2, nm * HOP_SEC, ny * HOP_SEC) + 0.1;
  const al = youLive ? state.aligner : null;
  const res = !youLive && state.result && state.you === you ? state.result : null;
  const mapTo = (i: number): number => {
    if (al) return i < al.map.length ? al.map[i] : -1;
    if (res) return i < res.map.length ? res.map[i] : -1;
    const j = i - shift; return model && j >= 0 && j < nm ? j : -1;
  };
  const devAt = (i: number): number => {
    if (al) return i < al.sim.length ? 1 - al.sim[i] : NaN;
    if (res) return i < res.dev.length ? res.dev[i] : NaN;
    return NaN;
  };
  return { model, you, shift, span, mapTo, devAt, guide: al ? al.position : -1 };
}

/** ずれ 0..1 → 色 (緑 → 黄 → 赤) */
export function devColor(d: number): string {
  const t = Math.max(0, Math.min(1, d));
  const h = 140 - 135 * Math.min(1, t * 1.6);
  return `hsl(${h.toFixed(0)} 85% ${(52 - 6 * t).toFixed(0)}%)`;
}
