import type { Take } from "../dsp/take";
import { dtw } from "./align";
import { finalFeats, formantDist, formantSim, shapeDist, shapeSim, SPEECH_DB, type Feat } from "./features";

export type Part = "timbre" | "consonant" | "pitch" | "rhythm";
export type Weights = Record<Part, number>;

export const PART_LABEL: Record<Part, string> = { timbre: "母音の響き", consonant: "子音", pitch: "抑揚", rhythm: "長さ・リズム" };
export const DEFAULT_WEIGHTS: Weights = { timbre: 0.45, consonant: 0.2, pitch: 0.15, rhythm: 0.2 };

export interface ScoreResult {
  total: number;
  /** 比べられなかった項目は null */
  parts: Record<Part, number | null>;
  /** あなたの各フレーム → お手本のフレーム */
  map: Int32Array;
  /** あなたの各フレームのずれ 0..1 (比べられないフレームは NaN) */
  dev: Float32Array;
  /** フォルマントの補正倍率 (あなた × scale ≒ お手本) */
  scale: number;
}

const median = (xs: number[]) => { const s = xs.slice().sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
const mean = (xs: number[]) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;

function speechSpan(fs: Feat[]): number {
  const idx = fs.map((f, i) => f.level > SPEECH_DB ? i : -1).filter(i => i >= 0);
  return idx.length ? idx[idx.length - 1] - idx[0] + 1 : 0;
}

/** あなたの録音をお手本と比べて採点する (録音を止めたあと 1 回だけ実行) */
export function scoreTakes(you: Take, model: Take, weights: Weights = DEFAULT_WEIGHTS): ScoreResult {
  const A = finalFeats(you), B = finalFeats(model);
  const { map } = dtw(A, B, 2);
  const dev = new Float32Array(A.length).fill(NaN);

  // 声道の長さの違い (男女差など) を一律の倍率で補正する。
  // 母音で大きく動く F1・F2 ではなく、比較的安定な F3 の比から推定する。
  // F3 が取れない (F2 と重なる) ときは F1・F2 の比を半分だけ使う
  const d3: number[] = [], d12: number[] = [];
  for (let i = 0; i < A.length; i++) {
    const a = A[i].lf, b = B[map[i]].lf;
    if (!a || !b || A[i].level <= SPEECH_DB) continue;
    d12.push((b[0] - a[0] + b[1] - a[1]) / 2);
    if (!Number.isNaN(a[2]) && !Number.isNaN(b[2])) d3.push(b[2] - a[2]);
  }
  const diffs = d3.length >= Math.max(5, d12.length * 0.3) ? d3 : d12.map(d => d * 0.5);
  const scale = Math.max(-0.22, Math.min(0.22, median(diffs)));

  const tim: number[] = [], con: number[] = [], semis: number[] = [];
  let mismatch = 0, speech = 0;
  // あなたが声を出している区間だけを比べる (前後の無音・雑音は採点しない)
  let a0 = A.findIndex(f => f.level > SPEECH_DB), a1 = A.length - 1;
  while (a1 > 0 && A[a1].level <= SPEECH_DB) a1--;
  if (a0 < 0) { a0 = 0; a1 = -1; }
  for (let i = a0; i <= a1; i++) {
    const a = A[i], b = B[map[i]];
    if (a.level <= SPEECH_DB && b.level <= SPEECH_DB) continue;
    speech++;
    const fd = formantDist(a, b, scale);
    if (fd !== null && a.level > SPEECH_DB) {
      const s = formantSim(fd); tim.push(s); dev[i] = 1 - s;
    } else if (!a.voiced && !b.voiced && a.level > SPEECH_DB && b.level > SPEECH_DB) {
      const s = shapeSim(shapeDist(a, b)) * Math.exp(-((Math.abs(a.level - b.level) / 18) ** 2));
      con.push(s); dev[i] = 1 - s;
    } else if (b.lf && b.level > SPEECH_DB && a.level > SPEECH_DB) {
      // お手本は母音なのに、あなたの側でフォルマントが取れない (無声・雑音など)
      const s = a.voiced ? 0.45 : 0.1; tim.push(s); dev[i] = 1 - s;
    } else if (a.voiced !== b.voiced && Math.max(a.level, b.level) > SPEECH_DB) {
      mismatch++; dev[i] = 0.7;
    }
    if (a.voiced && b.voiced) semis.push(a.st - b.st);
  }

  // 抑揚: 声の高さの違いを差し引いた上で、上がり下がりの形を比べる
  let pitch: number | null = null;
  if (semis.length >= 12) {
    const off = median(semis);
    const rmse = Math.sqrt(mean(semis.map(d => (d - off) ** 2)));
    pitch = 100 * Math.exp(-((Math.max(0, rmse - 0.4) / 2) ** 2));
  }

  // 長さ・リズム: 全体の長さの比と、時間合わせの曲がり具合
  const la = speechSpan(A), lb = speechSpan(B);
  let rhythm: number | null = null;
  if (la > 5 && lb > 5) {
    const r = Math.log(la / lb);
    let warp = 0, cnt = 0;
    const o = A.findIndex(f => f.level > SPEECH_DB), ob = B.findIndex(f => f.level > SPEECH_DB);
    for (let i = o; i < o + la && i < A.length; i++) {
      const expect = ob + (i - o) * lb / la;
      warp += Math.abs(map[i] - expect) / lb; cnt++;
    }
    warp /= Math.max(1, cnt);
    rhythm = 100 * Math.exp(-((Math.max(0, Math.abs(r) - 0.08) / 0.45) ** 2)) * Math.exp(-((Math.max(0, warp - 0.03) / 0.12) ** 2));
  }

  const voicing = speech ? 1 - 0.6 * mismatch / speech : 1;
  const parts: ScoreResult["parts"] = {
    timbre: tim.length >= 5 ? 100 * mean(tim) * voicing : null,
    consonant: con.length >= 4 ? 100 * mean(con) : null,
    pitch,
    rhythm,
  };
  let s = 0, w = 0;
  // 音そのもの (母音か子音) を比べられないときは点数を出さない
  if (parts.timbre === null && parts.consonant === null) return { total: 0, parts, map, dev, scale: Math.exp(scale) };
  for (const k of Object.keys(parts) as Part[]) {
    const v = parts[k];
    if (v !== null) { s += v * weights[k]; w += weights[k]; }
  }
  const total = w ? Math.round(s / w) : 0;
  return { total, parts, map, dev, scale: Math.exp(scale) };
}
