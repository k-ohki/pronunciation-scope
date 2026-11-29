export type FFT = (re: Float64Array, im: Float64Array) => void;

const cache: Record<number, FFT> = {};

/** 基数 2 の in-place FFT (N は 2 のべき乗) */
export function getFFT(N: number): FFT {
  if (cache[N]) return cache[N];
  const bits = Math.log2(N), rev = new Uint32Array(N), cs = new Float64Array(N / 2), sn = new Float64Array(N / 2);
  for (let i = 0; i < N; i++) { let r = 0, x = i; for (let b = 0; b < bits; b++) { r = (r << 1) | (x & 1); x >>= 1; } rev[i] = r; }
  for (let i = 0; i < N / 2; i++) { cs[i] = Math.cos(2 * Math.PI * i / N); sn[i] = -Math.sin(2 * Math.PI * i / N); }
  const f: FFT = (re, im) => {
    for (let i = 0; i < N; i++) { const j = rev[i]; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let size = 2; size <= N; size <<= 1) {
      const half = size >> 1, step = N / size;
      for (let i = 0; i < N; i += size) for (let j = 0; j < half; j++) {
        const k = j * step, a = i + j, b = a + half;
        const tr = re[b] * cs[k] - im[b] * sn[k], ti = re[b] * sn[k] + im[b] * cs[k];
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
  };
  return (cache[N] = f);
}

export const hann = (L: number): Float32Array => { const w = new Float32Array(L); for (let i = 0; i < L; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (L - 1)); return w; };
export const hamm = (L: number): Float32Array => { const w = new Float32Array(L); for (let i = 0; i < L; i++) w[i] = 0.54 - 0.46 * Math.cos(2 * Math.PI * i / (L - 1)); return w; };
