import { ROW_HZ, R, MAX_SEC, HOP_SEC } from "./constants";
import { getFFT, hann, hamm, type FFT } from "./fft";

const LPC_ORDER = 12;

/** 1 列分のスペクトル (dB)。mx は最大値 */
export type Spec = Float32Array & { mx: number };

export interface Frame {
  /** 広帯域 (6 ms 窓) — フォルマント表示用 */
  w: Spec;
  /** 狭帯域 (40 ms 窓) — 倍音表示用 */
  n: Spec;
  rms: number;
  /** 基本周波数 (Hz)。無声は 0 */
  f0: number;
  /** [F1, F2, F3] (Hz)。検出できなければ null */
  F: number[] | null;
}


/**
 * 1 回の録音（またはファイル）を表す。サンプルを push しながら
 * フレーム単位でスペクトル・ピッチ・フォルマントを解析する。
 */
export class Take {
  readonly sr: number;
  x: Float32Array;
  len = 0;
  private d: number;
  private srd: number;
  private xd: Float32Array;
  private lend = 0;
  private K = 15;
  private h: Float32Array;
  private hop: number;
  readonly cap: number;
  private N: number;
  private fft: FFT;
  private Ln: number;
  private Lw: number;
  private wn: Float32Array;
  private ww: Float32Array;
  private re: Float64Array;
  private im: Float64Array;
  private Wp: number;
  private minLag: number;
  private maxLag: number;
  private Lf: number;
  private wf: Float32Array;
  /** ピッチ用の作業領域 */
  private seg: Float64Array;
  private nc: Float64Array;
  /** フォルマント包絡を評価する周波数と cos/sin 表 (毎フレームの三角関数を省く) */
  private envF: Float64Array;
  private envCos: Float64Array;
  private envSin: Float64Array;
  frames: Frame[] = [];
  refW = -200;
  refN = -200;
  maxRms = 0;
  done = false;

  constructor(sr: number, maxSec = MAX_SEC) {
    this.sr = sr; this.x = new Float32Array(Math.ceil(sr * maxSec));
    this.d = Math.max(1, Math.round(sr / 11025)); this.srd = sr / this.d;
    this.xd = new Float32Array(Math.ceil(this.x.length / this.d) + 1);
    const fc = 0.42 / this.d, K = this.K;
    this.h = new Float32Array(2 * K + 1);
    for (let k = -K; k <= K; k++) { const s = k === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * k) / (Math.PI * k); this.h[k + K] = s * (0.54 + 0.46 * Math.cos(Math.PI * k / K)); }
    this.hop = Math.round(sr * HOP_SEC); this.cap = Math.ceil(this.x.length / this.hop);
    this.N = 1 << Math.ceil(Math.log2(sr * 0.04)); this.fft = getFFT(this.N);
    this.Ln = Math.round(sr * 0.04); this.Lw = Math.round(sr * 0.006);
    this.wn = hann(this.Ln); this.ww = hann(this.Lw);
    this.re = new Float64Array(this.N); this.im = new Float64Array(this.N);
    this.Wp = Math.round(this.srd * 0.035); this.minLag = Math.floor(this.srd / 450); this.maxLag = Math.ceil(this.srd / 70);
    this.Lf = Math.round(this.srd * 0.025); this.wf = hamm(this.Lf);
    this.seg = new Float64Array(this.Wp + this.maxLag + 2); this.nc = new Float64Array(this.maxLag + 2);
    const top = Math.min(5000, this.srd / 2 - 150), nf = Math.floor((top - 100) / 15) + 1, P = LPC_ORDER + 1;
    this.envF = new Float64Array(nf); this.envCos = new Float64Array(nf * P); this.envSin = new Float64Array(nf * P);
    for (let i = 0; i < nf; i++) {
      const f = 100 + i * 15, w = 2 * Math.PI * f / this.srd; this.envF[i] = f;
      for (let k = 0; k < P; k++) { this.envCos[i * P + k] = Math.cos(w * k); this.envSin[i * P + k] = Math.sin(w * k); }
    }
  }

  get dur(): number { return this.len / this.sr; }
  get hopSamples(): number { return this.hop; }

  /** 解析済みフレーム [a, b) とその区間の音だけを持つ Take を作る (再解析しないので速い) */
  slice(a: number, b: number): Take {
    a = Math.max(0, a); b = Math.min(this.frames.length, b);
    const s0 = Math.min(this.len, a * this.hop), s1 = Math.max(s0, Math.min(this.len, b * this.hop));
    const t = new Take(this.sr, (s1 - s0 + 1) / this.sr);
    t.x.set(this.x.subarray(s0, s1)); t.len = s1 - s0;
    t.frames = this.frames.slice(a, b);
    for (const f of t.frames) {
      if (f.w.mx > t.refW) t.refW = f.w.mx; if (f.n.mx > t.refN) t.refN = f.n.mx; if (f.rms > t.maxRms) t.maxRms = f.rms;
    }
    t.done = true; return t;
  }

  /** サンプルを追加する。バッファが満杯になったら true */
  push(chunk: Float32Array): boolean {
    const n = Math.min(chunk.length, this.x.length - this.len);
    this.x.set(chunk.subarray(0, n), this.len); this.len += n;
    const { d, K, h, x } = this;
    while ((this.lend * d) + K < this.len && this.lend < this.xd.length) {
      const c = this.lend * d; let s = 0;
      for (let k = -K; k <= K; k++) { const i = c + k; if (i >= 0 && i < this.len) s += h[k + K] * x[i]; }
      this.xd[this.lend++] = s;
    }
    return n < chunk.length;
  }

  /** 解析できるところまでフレームを進める (budgetMs で 1 回あたりの処理時間を制限) */
  process(final = false, budgetMs = Infinity): void {
    const need = Math.max(this.Ln >> 1, (this.maxLag + this.Wp) * this.d);
    const deadline = performance.now() + budgetMs;
    while (this.frames.length < this.cap && performance.now() < deadline) {
      const c = this.frames.length * this.hop;
      if (final ? c >= this.len : c + need > this.len) break;
      this.frames.push(this.frame(c));
    }
  }

  finish(): this {
    while (this.lend < Math.ceil(this.len / this.d)) {
      const c = this.lend * this.d; let s = 0;
      for (let k = -this.K; k <= this.K; k++) { const i = c + k; if (i >= 0 && i < this.len) s += this.h[k + this.K] * this.x[i]; }
      this.xd[this.lend++] = s;
    }
    this.process(true); this.done = true; this.cleanup(); return this;
  }

  /** 実信号 2 本 (広帯域・狭帯域窓) を 1 回の複素 FFT でまとめて変換する */
  private specs(c: number): [Spec, Spec] {
    const { re, im, x, N, Lw, Ln, ww, wn } = this; re.fill(0); im.fill(0);
    const sw = c - (Lw >> 1), sn = c - (Ln >> 1);
    for (let k = 0; k < Lw; k++) { const i = sw + k; re[k] = (i > 0 && i < this.len) ? (x[i] - 0.95 * x[i - 1]) * ww[k] : 0; }
    for (let k = 0; k < Ln; k++) { const i = sn + k; im[k] = (i > 0 && i < this.len) ? (x[i] - 0.95 * x[i - 1]) * wn[k] : 0; }
    this.fft(re, im);
    const w = new Float32Array(R) as Spec, n = new Float32Array(R) as Spec, bin = this.sr / N, M = N - 1;
    let mw = -200, mn = -200;
    for (let r = 0; r < R; r++) {
      const b0 = Math.floor(r * ROW_HZ / bin), b1 = Math.max(b0, Math.floor((r + 1) * ROW_HZ / bin));
      let pw = 0, pn = 0;
      for (let b = b0; b <= b1 && b < N / 2; b++) {
        const j = (N - b) & M, ar = re[b] + re[j], ai = im[b] - im[j], br = im[b] + im[j], bi = re[b] - re[j];
        const qa = 0.25 * (ar * ar + ai * ai), qb = 0.25 * (br * br + bi * bi);
        if (qa > pw) pw = qa; if (qb > pn) pn = qb;
      }
      const vw = 10 * Math.log10(pw + 1e-14), vn = 10 * Math.log10(pn + 1e-14);
      w[r] = vw; n[r] = vn; if (vw > mw) mw = vw; if (vn > mn) mn = vn;
    }
    w.mx = mw; n.mx = mn; return [w, n];
  }

  private xdAt(i: number): number { return (i >= 0 && i < this.lend) ? this.xd[i] : 0; }

  private pitch(cd: number): number {
    const { Wp, minLag, maxLag, seg, nc } = this, st = cd - (Wp >> 1), S = Wp + maxLag + 2;
    for (let k = 0; k < S; k++) seg[k] = this.xdAt(st + k);
    let e0 = 0; for (let k = 0; k < Wp; k++) e0 += seg[k] * seg[k];
    if (e0 < 1e-7) return 0;
    let el = 0; for (let k = 0; k < Wp; k++) el += seg[k + minLag] * seg[k + minLag];
    let best = 0;
    for (let l = minLag; l <= maxLag + 1; l++) {
      let num = 0; for (let k = 0; k < Wp; k++) num += seg[k] * seg[k + l];
      nc[l] = el > 0 ? num / Math.sqrt(e0 * el) : 0; if (l <= maxLag && nc[l] > best) best = nc[l];
      el += seg[l + Wp] * seg[l + Wp] - seg[l] * seg[l]; if (el < 0) el = 0;
    }
    if (best < 0.6) return 0;
    for (let l = minLag + 1; l <= maxLag; l++) {
      if (nc[l] >= 0.86 * best && nc[l] >= nc[l - 1] && nc[l] >= nc[l + 1]) {
        const a = nc[l - 1], b = nc[l], c2 = nc[l + 1], den = a - 2 * b + c2, off = den < 0 ? 0.5 * (a - c2) / den : 0;
        return this.srd / (l + off);
      }
    }
    return 0;
  }

  /** LPC (次数 12) の包絡線ピークから F1〜F3 を取る */
  private formants(cd: number): number[] | null {
    const L = this.Lf, st = cd - (L >> 1), s = new Float64Array(L), p = LPC_ORDER;
    for (let k = 0; k < L; k++) s[k] = (this.xdAt(st + k) - 0.97 * this.xdAt(st + k - 1)) * this.wf[k];
    const r = new Float64Array(p + 1);
    for (let i = 0; i <= p; i++) { let a = 0; for (let k = 0; k + i < L; k++) a += s[k] * s[k + i]; r[i] = a; }
    if (r[0] <= 1e-12) return null; r[0] *= 1.0001;
    const a = new Float64Array(p + 1); a[0] = 1; let e = r[0];
    for (let i = 1; i <= p; i++) {
      let acc = r[i]; for (let j = 1; j < i; j++) acc += a[j] * r[i - j];
      const k = -acc / e, t = a.slice(); for (let j = 1; j < i; j++) a[j] = t[j] + k * t[i - j]; a[i] = k; e *= (1 - k * k); if (e <= 0) return null;
    }
    const fs = this.envF, nf = fs.length, P = p + 1, env = new Float64Array(nf), C = this.envCos, Sn = this.envSin;
    for (let i = 0; i < nf; i++) {
      let re = 0, im = 0; const o = i * P;
      for (let k = 0; k <= p; k++) { re += a[k] * C[o + k]; im -= a[k] * Sn[o + k]; }
      env[i] = -10 * Math.log10(re * re + im * im + 1e-20);
    }
    const peaks: number[] = [];
    for (let i = 1; i < env.length - 1; i++) if (env[i] > env[i - 1] && env[i] >= env[i + 1]) {
      const y0 = env[i - 1], y1 = env[i], y2 = env[i + 1], den = y0 - 2 * y1 + y2, off = den < 0 ? 0.5 * (y0 - y2) / den : 0;
      peaks.push(fs[i] + off * 15);
    }
    const F1 = peaks.find(f => f >= 200 && f <= 1150); if (!F1) return null;
    const F2 = peaks.find(f => f > F1 + 150 && f >= 550 && f <= 3300); if (!F2) return null;
    const F3 = peaks.find(f => f > F2 + 200 && f >= 1300 && f <= 4300) || 0;
    return [F1, F2, F3];
  }

  private frame(c: number): Frame {
    const [w, n] = this.specs(c);
    if (w.mx > this.refW) this.refW = w.mx; if (n.mx > this.refN) this.refN = n.mx;
    let e = 0; const st = c - (this.Ln >> 1); let cnt = 0;
    for (let k = 0; k < this.Ln; k++) { const i = st + k; if (i >= 0 && i < this.len) { e += this.x[i] * this.x[i]; cnt++; } }
    const rms = Math.sqrt(e / Math.max(1, cnt)); if (rms > this.maxRms) this.maxRms = rms;
    const cd = Math.round(c / this.d);
    let f0 = rms > 0.002 ? this.pitch(cd) : 0;
    if (f0 && rms < this.maxRms * 0.05) f0 = 0;
    const F = f0 ? this.formants(cd) : null;
    return { w, n, rms, f0, F };
  }

  /** 小さい音のフレームを捨て、f0 / フォルマントに 3 点メディアンをかける */
  private cleanup(): void {
    const fr = this.frames, th = this.maxRms * 0.06;
    for (const f of fr) if (f.rms < th) { f.f0 = 0; f.F = null; }
    const med = (a: number, b: number, c: number) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
    const f0 = fr.map(f => f.f0);
    for (let i = 1; i < fr.length - 1; i++) if (f0[i] && f0[i - 1] && f0[i + 1]) fr[i].f0 = med(f0[i - 1], f0[i], f0[i + 1]);
    for (let j = 0; j < 3; j++) {
      const v = fr.map(f => f.F ? f.F[j] : 0);
      for (let i = 1; i < fr.length - 1; i++) if (v[i] && v[i - 1] && v[i + 1]) fr[i].F![j] = med(v[i - 1], v[i], v[i + 1]);
    }
  }
}
