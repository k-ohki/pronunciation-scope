import { HOP_SEC, MAX_SEC } from "./constants";
import { Take } from "./take";

/** 完結したサンプル列を解析して Take にする */
export function analyze(x: Float32Array, sr: number): Take {
  const t = new Take(sr, Math.min(MAX_SEC, x.length / sr + 0.05));
  t.push(x);
  return t.finish();
}

/** 前後の余白 (フレーム数) */
const PAD_FRAMES = Math.round(0.12 / HOP_SEC);

/**
 * 録音の前後の無音を削る。解析済みのフレームをそのまま切り出すので再解析しない
 * (停止ボタンを押した直後にメインスレッドが固まらないように)。
 */
export function trimAndAnalyze(raw: Take): Take {
  const fr = raw.frames, th = raw.maxRms * 0.08;
  const a = fr.findIndex(f => f.rms > th);
  if (a < 0) return raw;
  let b = fr.length - 1;
  while (b > 0 && fr[b].rms <= th) b--;
  return raw.slice(a - PAD_FRAMES, b + PAD_FRAMES + 1);
}
