import { alignDist, formantDist, formantSim, isVoice, noiseOf, NOISE_FRAMES, shapeDist, shapeSim, SPEECH_DB, type Feat } from "./features";

/**
 * DTW で 2 つの特徴列を時間合わせする。step フレームおきに間引いて計算し、
 * a 側 (あなた) の各フレームに対応する b 側 (お手本) のフレーム番号を返す。
 * 計算量は (n/step)×(m/step)。8 秒同士でも 500×500 程度。
 */
export function dtw(a: Feat[], b: Feat[], step = 2): { map: Int32Array; path: [number, number][] } {
  const n = Math.ceil(a.length / step), m = Math.ceil(b.length / step);
  const map = new Int32Array(a.length);
  if (!n || !m) return { map, path: [] };
  const INF = 1e18, D = new Float64Array(n * m).fill(INF);
  const P = new Uint8Array(n * m); // 0: 斜め 1: a だけ進む 2: b だけ進む
  // 傾きの極端な対応を禁じる帯 (Sakoe-Chiba)
  const band = Math.max(8, Math.round(Math.max(n, m) * 0.3));
  const WARP = 0.3;
  for (let i = 0; i < n; i++) {
    const c = Math.round(i * (m - 1) / Math.max(1, n - 1)), j0 = Math.max(0, c - band), j1 = Math.min(m - 1, c + band);
    for (let j = j0; j <= j1; j++) {
      const d = alignDist(a[i * step], b[j * step]);
      if (i === 0 && j === 0) { D[0] = d; continue; }
      let best = INF, p = 0;
      if (i > 0 && j > 0 && D[(i - 1) * m + j - 1] < best) { best = D[(i - 1) * m + j - 1]; p = 0; }
      if (i > 0 && D[(i - 1) * m + j] + WARP < best) { best = D[(i - 1) * m + j] + WARP; p = 1; }
      if (j > 0 && D[i * m + j - 1] + WARP < best) { best = D[i * m + j - 1] + WARP; p = 2; }
      D[i * m + j] = best + d; P[i * m + j] = p;
    }
  }
  const path: [number, number][] = [];
  let i = n - 1, j = m - 1;
  if (D[i * m + j] >= INF) { // 帯から外れた場合は対角線で代用
    for (let k = 0; k < a.length; k++) map[k] = Math.round(k * (b.length - 1) / Math.max(1, a.length - 1));
    return { map, path: Array.from({ length: n }, (_, k) => [k * step, map[k * step]]) };
  }
  while (i > 0 || j > 0) {
    path.push([i * step, j * step]);
    const p = P[i * m + j];
    if (p === 0) { i--; j--; } else if (p === 1) i--; else j--;
    if (i < 0) i = 0; if (j < 0) j = 0;
  }
  path.push([0, 0]); path.reverse();
  // 間引いた対応を全フレームに広げる
  let k = 0;
  for (let x = 0; x < a.length; x++) {
    while (k + 1 < path.length && path[k + 1][0] <= x) k++;
    const [ax, bx] = path[k], nx = path[Math.min(k + 1, path.length - 1)];
    const u = nx[0] > ax ? (x - ax) / (nx[0] - ax) : 0;
    map[x] = Math.min(b.length - 1, Math.round(bx + (nx[1] - bx) * u));
  }
  return { map, path };
}

/**
 * 録音中のリアルタイム追従。新しいフレームが来るたびに、お手本側の位置を
 * 0〜5 フレーム先の中から一番近いところへ進める (1 フレームあたり 6 回の距離計算だけ)。
 * 同じ位置に留まり続けるほど、進む方を優先する (局所的な一致に引っかからないように)。
 */
export class OnlineAligner {
  /** あなたの各フレーム → お手本のフレーム (話し始める前は -1) */
  readonly map: number[] = [];
  /** あなたの各フレームの一致度 0..1 (比較できないフレームは NaN) */
  readonly sim: number[] = [];
  onset = -1;
  private j = 0;
  private scaleSum = 0;
  private scaleN = 0;
  private readonly modelOnset: number;
  /** なめらかにした一致度 (メーター表示用) */
  smooth = NaN;
  private sum = 0;
  private cnt = 0;
  private readonly head: Feat[] = [];
  private noise = 0;
  private stall = 0;

  constructor(private readonly model: Feat[]) {
    const o = model.findIndex(f => f.level > SPEECH_DB);
    this.modelOnset = o < 0 ? 0 : o;
  }

  /** これまでの一致度の平均 (0..100) */
  get running(): number { return this.cnt ? 100 * this.sum / this.cnt : NaN; }
  /** 声道の長さの補正倍率 (あなた × scale ≒ お手本) */
  get scale(): number { return this.scaleN ? Math.exp(Math.max(-0.22, Math.min(0.22, this.scaleSum / this.scaleN))) : 1; }
  /** お手本上の現在位置 */
  get position(): number { return this.onset < 0 ? -1 : this.j; }

  push(f: Feat): void {
    const i = this.map.length;
    if (this.onset < 0) {
      if (this.head.length < NOISE_FRAMES) {
        this.head.push(f);
        if (this.head.length === NOISE_FRAMES) this.noise = noiseOf(this.head);
        this.map.push(-1); this.sim.push(NaN); return;
      }
      if (isVoice(f, this.noise)) { this.onset = i; this.j = this.modelOnset; }
      else { this.map.push(-1); this.sim.push(NaN); return; }
    }
    const M = this.model;
    let best = Infinity, bj = this.j;
    const end = M.length - 1;
    for (let s = 0; s <= 5; s++) {
      const j = Math.min(end, this.j + s);
      if (s > 0 && j === this.j) break;
      const pen = s === 0 ? (j === end ? 0 : 0.05 * (1 + this.stall)) : s === 1 ? 0 : 0.05 * (s - 1);
      const d = alignDist(f, M[j]) + pen;
      if (d < best) { best = d; bj = j; }
    }
    this.stall = bj === this.j ? this.stall + 1 : 0;
    this.j = bj;
    this.map.push(bj);
    const m = M[bj];
    let sim = NaN;
    if (f.level > SPEECH_DB) {
      if (f.lf && m.lf) {
        const has3 = !Number.isNaN(m.lf[2]) && !Number.isNaN(f.lf[2]);
        this.scaleSum += has3 ? m.lf[2] - f.lf[2] : 0.25 * (m.lf[0] - f.lf[0] + m.lf[1] - f.lf[1]); this.scaleN++;
        const sc = this.scaleN ? Math.max(-0.22, Math.min(0.22, this.scaleSum / this.scaleN)) : 0;
        const d = formantDist(f, m, sc);
        if (d !== null) sim = formantSim(d);
      } else if (!f.voiced && !m.voiced && m.level > SPEECH_DB) {
        sim = shapeSim(shapeDist(f, m));
      } else if (f.voiced !== m.voiced) {
        sim = 0.35;
      }
    }
    this.sim.push(sim);
    if (!Number.isNaN(sim)) {
      this.sum += sim; this.cnt++;
      this.smooth = Number.isNaN(this.smooth) ? sim : this.smooth + 0.12 * (sim - this.smooth);
    }
  }
}
