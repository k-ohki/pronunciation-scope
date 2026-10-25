import { analyze } from "./analyze";
import type { Take } from "./take";

/** フォルマント合成による i → ɑ → u のデモ音声 */
export function synthDemo(): Take {
  const sr = 24000, dur = 1.7, n = Math.round(sr * dur), out = new Float32Array(n);
  const P = [[0,437,2700,3100],[0.35,437,2700,3100],[0.65,900,1500,2800],[0.95,900,1500,2800],[1.3,460,1100,2600],[1.7,460,1100,2600]];
  const at = (t: number): number[] => {
    for (let i = 1; i < P.length; i++) if (t <= P[i][0]) {
      const A = P[i - 1], B = P[i], u = (t - A[0]) / (B[0] - A[0]), s = u * u * (3 - 2 * u);
      return [1, 2, 3].map(j => A[j] + (B[j] - A[j]) * s);
    }
    return P[P.length - 1].slice(1);
  };
  const BW = [90, 110, 160, 250];
  const st = [[0,0],[0,0],[0,0],[0,0]];
  let ph = 0, g1 = 0, g2 = 0, seed = 7;
  for (let i = 0; i < n; i++) {
    const t = i / sr, f0 = 215 - 45 * t / dur; ph += f0 / sr; let src = 0; if (ph >= 1) { ph -= 1; src = 1; }
    seed = (seed * 16807) % 2147483647; src += ((seed / 2147483647) - 0.5) * 0.01;
    g1 += 0.12 * (src - g1); g2 += 0.12 * (g1 - g2); let v = g2;
    const F = at(t).concat([3700]);
    for (let k = 0; k < 4; k++) {
      const r = Math.exp(-Math.PI * BW[k] / sr), B = 2 * r * Math.cos(2 * Math.PI * F[k] / sr), C = -r * r, A = 1 - B - C;
      const y = A * v + B * st[k][0] + C * st[k][1]; st[k][1] = st[k][0]; st[k][0] = y; v = y;
    }
    out[i] = v * Math.min(1, t / 0.06) * Math.min(1, (dur - t) / 0.14);
  }
  let m = 0; for (const v of out) m = Math.max(m, Math.abs(v)); for (let i = 0; i < n; i++) out[i] *= 0.5 / m;
  return analyze(out, sr);
}
