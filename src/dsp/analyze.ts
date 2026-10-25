import { MAX_SEC } from "./constants";
import { Take } from "./take";

/** 完結したサンプル列を解析して Take にする */
export function analyze(x: Float32Array, sr: number): Take {
  const t = new Take(sr, Math.min(MAX_SEC, x.length / sr + 0.05));
  t.push(x);
  return t.finish();
}

/** 録音の前後の無音を削って解析し直す */
export function trimAndAnalyze(raw: Take): Take {
  const x = raw.x.subarray(0, raw.len), sr = raw.sr, fr = raw.frames;
  const th = raw.maxRms * 0.08;
  const a = fr.findIndex(f => f.rms > th);
  let b = fr.length - 1;
  while (b > 0 && fr[b].rms <= th) b--;
  if (a < 0) return analyze(x, sr);
  const pad = Math.round(0.12 * sr), s0 = Math.max(0, a * raw.hopSamples - pad), s1 = Math.min(x.length, b * raw.hopSamples + pad);
  return analyze(x.slice(s0, s1), sr);
}
