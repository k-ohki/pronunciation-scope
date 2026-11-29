import { R, ROW_HZ } from "../dsp/constants";
import type { Frame, Take } from "../dsp/take";

/** 比較用の 1 フレーム分の特徴 */
export interface Feat {
  /** スペクトルの形 (メル帯域の dB から平均を引いたもの) */
  shape: Float32Array;
  /** 録音内の最大音量に対する音量 (dB, -60..0) */
  level: number;
  voiced: boolean;
  /** log(F1), log(F2), log(F3)。F3 が無ければ NaN。フォルマントが無ければ null */
  lf: [number, number, number] | null;
  /** 半音 (100 Hz 基準)。無声は NaN */
  st: number;
  /** 絶対音量 (RMS) */
  rms: number;
}

export const NB = 16;
/** メル尺度で等間隔な帯域の境界 (スペクトル行番号) */
const EDGES: number[] = (() => {
  const mel = (f: number) => 2595 * Math.log10(1 + f / 700), inv = (m: number) => 700 * (10 ** (m / 2595) - 1);
  const a = mel(120), b = mel(7600), out: number[] = [];
  for (let i = 0; i <= NB; i++) out.push(Math.min(R - 1, Math.round(inv(a + (b - a) * i / NB) / ROW_HZ)));
  return out;
})();

/** 音声区間とみなす音量 (dB) */
export const SPEECH_DB = -32;

export function frameFeat(f: Frame, maxRms: number): Feat {
  const shape = new Float32Array(NB);
  let mean = 0;
  for (let b = 0; b < NB; b++) {
    const r0 = EDGES[b], r1 = Math.max(r0 + 1, EDGES[b + 1]);
    let s = 0; for (let r = r0; r < r1; r++) s += f.w[r];
    shape[b] = s / (r1 - r0); mean += shape[b];
  }
  mean /= NB;
  for (let b = 0; b < NB; b++) shape[b] -= mean;
  const level = Math.max(-60, 20 * Math.log10((f.rms + 1e-9) / (maxRms + 1e-9)));
  const lf: Feat["lf"] = f.F ? [Math.log(f.F[0]), Math.log(f.F[1]), f.F[2] ? Math.log(f.F[2]) : NaN] : null;
  return { shape, level, voiced: f.f0 > 0, lf, st: f.f0 > 0 ? 12 * Math.log2(f.f0 / 100) : NaN, rms: f.rms };
}

const cache = new WeakMap<Take, Feat[]>();

/**
 * Take の全フレームの特徴。録音中は増えた分だけ計算する。
 * 録音中は最大音量が変わるので、level はその時点の値で計算される (目安として使う)。
 */
export function takeFeats(t: Take): Feat[] {
  let fs = cache.get(t);
  if (!fs || (t.done && fs.length > t.frames.length)) { fs = []; cache.set(t, fs); }
  const ref = Math.max(t.maxRms, 0.02);
  for (let i = fs.length; i < t.frames.length; i++) fs.push(frameFeat(t.frames[i], ref));
  return fs;
}

/** 完成した Take の特徴を最大音量で計算し直す (録音中に作ったキャッシュを捨てる) */
export function finalFeats(t: Take): Feat[] {
  cache.delete(t);
  return takeFeats(t);
}

/** 冒頭 10 フレーム (約 80 ms) の音量の中央値を背景の雑音とみなす */
export const NOISE_FRAMES = 10;
export function noiseOf(fs: Feat[]): number {
  const xs = fs.slice(0, NOISE_FRAMES).map(f => f.rms).sort((a, b) => a - b);
  return xs.length ? xs[xs.length >> 1] : 0;
}

/** 声が出ているか (相対音量と、雑音に対する大きさの両方で判定) */
export function isVoice(f: Feat, noise: number, margin = 5): boolean {
  return f.level > SPEECH_DB + 4 && f.rms > Math.max(0.004, noise * margin);
}

/** 話し始めのフレーム (無ければ -1) */
export function onsetIndex(fs: Feat[]): number {
  if (fs.length <= NOISE_FRAMES) return -1;
  const noise = noiseOf(fs);
  for (let i = NOISE_FRAMES; i < fs.length; i++) if (isVoice(fs[i], noise)) return i;
  return -1;
}

/** スペクトル形の距離 (dB の RMS) */
export function shapeDist(a: Feat, b: Feat): number {
  let s = 0; for (let k = 0; k < NB; k++) { const d = a.shape[k] - b.shape[k]; s += d * d; }
  return Math.sqrt(s / NB);
}

/** 時間合わせ (DTW) 用の局所距離 */
export function alignDist(a: Feat, b: Feat): number {
  const sa = a.level > -45, sb = b.level > -45;
  if (!sa && !sb) return 0.1;
  let d = shapeDist(a, b) / 10 + Math.min(12, Math.abs(a.level - b.level)) / 25;
  if (a.voiced !== b.voiced) d += 0.35;
  if (a.lf && b.lf) d += 0.25 * (Math.abs(a.lf[0] - b.lf[0]) + Math.abs(a.lf[1] - b.lf[1]));
  return d;
}

/** フォルマントの差 (log 単位の重み付き RMS)。scale は声道の長さの補正 (log) */
export function formantDist(you: Feat, model: Feat, scale: number): number | null {
  if (!you.lf || !model.lf) return null;
  const W = [1, 1, 0.6];
  let s = 0, w = 0;
  for (let k = 0; k < 3; k++) {
    const a = you.lf[k], b = model.lf[k];
    if (Number.isNaN(a) || Number.isNaN(b)) continue;
    const d = a + scale - b; s += W[k] * d * d; w += W[k];
  }
  return w ? Math.sqrt(s / w) : null;
}

/** 同じ音でも話者で 0.1 程度ずれる。これより大きい差を減点する */
export const formantSim = (d: number) => Math.exp(-((Math.max(0, d - 0.03) / 0.12) ** 2));
export const shapeSim = (ds: number) => Math.exp(-((Math.max(0, ds - 3.5) / 6.5) ** 2));
