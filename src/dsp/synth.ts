import { analyze } from "./analyze";
import type { Take } from "./take";

/** [時刻 (秒), F1, F2, F3] の折れ線 */
export type FormantPath = number[][];

export interface SynthOptions {
  sr?: number;
  /** 時間の伸縮 (1 = そのまま) */
  stretch?: number;
  /** フォルマントを一律に何倍するか (声道の長さの違い) */
  scale?: number;
  /** f0 の始点・終点 (Hz) */
  f0?: [number, number];
}

/** フォルマント合成で母音の連なりを作る (デモとテスト用) */
export function synthPath(P: FormantPath, opts: SynthOptions = {}): Float32Array {
  const sr = opts.sr ?? 24000, st = opts.stretch ?? 1, sc = opts.scale ?? 1, [fa, fb] = opts.f0 ?? [215, 170];
  const dur = P[P.length - 1][0] * st, n = Math.round(sr * dur), out = new Float32Array(n);
  const at = (t: number): number[] => {
    t /= st;
    for (let i = 1; i < P.length; i++) if (t <= P[i][0]) {
      const A = P[i - 1], B = P[i], u = (t - A[0]) / (B[0] - A[0] || 1), s = u * u * (3 - 2 * u);
      return [1, 2, 3].map(j => (A[j] + (B[j] - A[j]) * s) * sc);
    }
    return P[P.length - 1].slice(1).map(v => v * sc);
  };
  const BW = [90, 110, 160, 250];
  const z = [[0, 0], [0, 0], [0, 0], [0, 0]];
  let ph = 0, g1 = 0, g2 = 0, seed = 7;
  for (let i = 0; i < n; i++) {
    const t = i / sr, f0 = fa + (fb - fa) * t / dur; ph += f0 / sr; let src = 0; if (ph >= 1) { ph -= 1; src = 1; }
    seed = (seed * 16807) % 2147483647; src += ((seed / 2147483647) - 0.5) * 0.01;
    g1 += 0.12 * (src - g1); g2 += 0.12 * (g1 - g2); let v = g2;
    const F = at(t).concat([3700 * sc]);
    for (let k = 0; k < 4; k++) {
      const r = Math.exp(-Math.PI * BW[k] / sr), B = 2 * r * Math.cos(2 * Math.PI * F[k] / sr), C = -r * r, A = 1 - B - C;
      const y = A * v + B * z[k][0] + C * z[k][1]; z[k][1] = z[k][0]; z[k][0] = y; v = y;
    }
    out[i] = v * Math.min(1, t / 0.06) * Math.min(1, (dur - t) / 0.14);
  }
  let m = 0; for (const v of out) m = Math.max(m, Math.abs(v)); for (let i = 0; i < n; i++) out[i] *= 0.5 / m;
  return out;
}

/** i → ɑ → u */
export const DEMO_PATH: FormantPath = [[0, 437, 2700, 3100], [0.35, 437, 2700, 3100], [0.65, 900, 1500, 2800], [0.95, 900, 1500, 2800], [1.3, 460, 1100, 2600], [1.7, 460, 1100, 2600]];

export function synthTake(P: FormantPath, opts: SynthOptions = {}): Take {
  return analyze(synthPath(P, opts), opts.sr ?? 24000);
}

/** フォルマント合成による i → ɑ → u のデモ音声 */
export function synthDemo(): Take {
  return synthTake(DEMO_PATH);
}
