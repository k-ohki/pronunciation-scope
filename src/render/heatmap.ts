import { FMAX, ROW_HZ, R, DR, IMG_H } from "../dsp/constants";
import type { Take } from "../dsp/take";
import { state } from "../state";

export const FMIN_LOG = 80;

// 黒 → 紫 → 赤 → 橙 → 淡黄
const HEAT = [[0,0,0,4],[.2,40,11,84],[.4,120,28,109],[.6,205,66,70],[.8,248,149,64],[1,252,255,164]];
const LUT = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  const e = i / 255; let k = 0; while (k < HEAT.length - 2 && e > HEAT[k + 1][0]) k++;
  const [p, a, b, c] = HEAT[k], [q, a2, b2, c2] = HEAT[k + 1], u = (e - p) / (q - p);
  LUT[i] = (255 << 24) | (Math.round(c + (c2 - c) * u) << 16) | (Math.round(b + (b2 - b) * u) << 8) | Math.round(a + (a2 - a) * u);
}

export type Axis = "lin" | "log";

/** 周波数 → 0..1 (下が 0) */
export function hzToFrac(f: number, axis: Axis): number {
  return axis === "lin" ? f / FMAX : Math.log(Math.max(f, FMIN_LOG) / FMIN_LOG) / Math.log(FMAX / FMIN_LOG);
}

const rowCache: Partial<Record<Axis, Float32Array>> = {};
/** 画像の各ピクセル行が参照するスペクトル行 (小数) */
function rowPositions(axis: Axis): Float32Array {
  return rowCache[axis] ??= (() => {
    const rows = new Float32Array(IMG_H);
    for (let y = 0; y < IMG_H; y++) {
      const fr = 1 - (y + 0.5) / IMG_H;
      const f = axis === "lin" ? fr * FMAX : FMIN_LOG * Math.pow(FMAX / FMIN_LOG, fr);
      rows[y] = Math.min(R - 1.001, f / ROW_HZ);
    }
    return rows;
  })();
}

interface ImgCache { img: HTMLCanvasElement; key: string; drawn: number; ref: number | null }
const caches = new WeakMap<Take, ImgCache>();

/** Take のスペクトログラム画像を (差分のみ) 更新して返す */
export function spectrogramImage(t: Take): HTMLCanvasElement {
  const { mode, axis } = state, key = mode + axis;
  let c = caches.get(t);
  if (!c || c.key !== key) {
    const img = document.createElement("canvas");
    img.width = Math.max(1, t.done ? t.frames.length : t.cap); img.height = IMG_H;
    c = { img, key, drawn: 0, ref: null }; caches.set(t, c);
  }
  const ref = mode === "wide" ? t.refW : t.refN;
  if (c.ref !== null && Math.abs(ref - c.ref) > 2) c.drawn = 0;
  if (c.drawn === 0) c.ref = ref;
  const n = t.frames.length - c.drawn;
  if (n <= 0) return c.img;
  const rows = rowPositions(axis);
  const g = c.img.getContext("2d")!, im = g.createImageData(n, IMG_H), px = new Uint32Array(im.data.buffer), lo = c.ref! - DR;
  for (let x = 0; x < n; x++) {
    const f = t.frames[c.drawn + x], col = mode === "wide" ? f.w : f.n;
    for (let y = 0; y < IMG_H; y++) {
      const p = rows[y], i = p | 0, u = p - i, v = col[i] * (1 - u) + col[i + 1] * u;
      let q = (v - lo) / DR; q = q < 0 ? 0 : q > 1 ? 1 : q; px[y * n + x] = LUT[(q * 255) | 0];
    }
  }
  g.putImageData(im, c.drawn, 0); c.drawn += n;
  return c.img;
}
