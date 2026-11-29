import { describe, expect, it } from "vitest";
import { synthTake, synthPath, DEMO_PATH, type FormantPath } from "../src/dsp/synth";
import { Take } from "../src/dsp/take";
import { trimAndAnalyze } from "../src/dsp/analyze";
import { scoreTakes } from "../src/score/score";
import { OnlineAligner, dtw } from "../src/score/align";
import { finalFeats, takeFeats } from "../src/score/features";

/** マイク録音を模す: 前後に無音 (弱い雑音) を付ける */
function withSilence(x: Float32Array, sr: number, pre = 0.4, post = 0.9): Float32Array {
  const out = new Float32Array(Math.round((pre + post) * sr) + x.length);
  let s = 11; for (let i = 0; i < out.length; i++) { s = (s * 16807) % 2147483647; out[i] = (s / 2147483647 - 0.5) * 0.002; }
  for (let i = 0; i < x.length; i++) out[Math.round(pre * sr) + i] += x[i];
  return out;
}

const one = (f1: number, f2: number, f3 = 3000): FormantPath => [[0, f1, f2, f3], [0.45, f1, f2, f3]];
const REV: FormantPath = [[0, 460, 1100, 2600], [0.35, 460, 1100, 2600], [0.65, 900, 1500, 2800], [0.95, 900, 1500, 2800], [1.3, 437, 2700, 3100], [1.7, 437, 2700, 3100]];

describe("scoreTakes", () => {
  const model = synthTake(DEMO_PATH);
  it("同じ音は満点近く", () => {
    expect(scoreTakes(synthTake(DEMO_PATH), model).total).toBeGreaterThanOrEqual(95);
  });
  it("話者の違い (声道長・声の高さ) は補正する", () => {
    const r = scoreTakes(synthTake(DEMO_PATH, { scale: 0.85, f0: [125, 100] }), model);
    expect(r.total).toBeGreaterThanOrEqual(90);
    expect(r.scale).toBeGreaterThan(1.1);
  });
  it("速さの違いは少しだけ減点", () => {
    const r = scoreTakes(synthTake(DEMO_PATH, { stretch: 1.25 }), model);
    expect(r.total).toBeGreaterThanOrEqual(85);
    expect(r.parts.rhythm!).toBeLessThan(100);
  });
  it("母音の並びが違えば大きく下がる", () => {
    expect(scoreTakes(synthTake(REV), model).total).toBeLessThan(70);
  });
  it("抑揚が逆なら抑揚の点が下がる", () => {
    const r = scoreTakes(synthTake(DEMO_PATH, { f0: [150, 240] }), model);
    expect(r.parts.pitch!).toBeLessThan(40);
  });
  it("近い母音の取り違えを区別する (i と ɪ、æ と ʌ)", () => {
    const iModel = synthTake(one(437, 2761, 3300));
    expect(scoreTakes(synthTake(one(437, 2761, 3300), { scale: 0.9 }), iModel).parts.timbre!).toBeGreaterThan(85);
    expect(scoreTakes(synthTake(one(483, 2365, 3300)), iModel).parts.timbre!).toBeLessThan(55);
    expect(scoreTakes(synthTake(one(753, 1426)), synthTake(one(669, 2349))).parts.timbre!).toBeLessThan(20);
  });
});

describe("align", () => {
  it("DTW は伸ばした録音を元の時間へ対応づける", () => {
    const a = finalFeats(synthTake(DEMO_PATH, { stretch: 1.5 })), b = finalFeats(synthTake(DEMO_PATH));
    const { map } = dtw(a, b);
    const mid = Math.round(a.length / 2);
    expect(Math.abs(map[mid] - b.length / 2)).toBeLessThan(b.length * 0.12);
    for (let i = 1; i < map.length; i++) expect(map[i]).toBeGreaterThanOrEqual(map[i - 1]);
  });
  it("リアルタイム追従: 512 サンプルずつ流し込み、話し始めを検出してお手本の上を前に進む", () => {
    const sr = 48000;
    const model = trimAndAnalyze(synthTake(DEMO_PATH, { sr }));
    const x = withSilence(synthPath(DEMO_PATH, { sr, scale: 0.9, f0: [140, 110] }), sr);
    const live = new Take(sr), al = new OnlineAligner(takeFeats(model));
    const t0 = performance.now();
    for (let p = 0; p < x.length; p += 512) {
      live.push(x.subarray(p, p + 512));
      live.process(false);
      const fs = takeFeats(live);
      for (let i = al.map.length; i < fs.length; i++) al.push(fs[i]);
    }
    const ms = performance.now() - t0, audio = x.length / sr * 1000;
    console.log(`live analysis: ${ms.toFixed(0)} ms for ${audio.toFixed(0)} ms of 48 kHz audio (${(100 * ms / audio).toFixed(1)}% of real time)`);
    expect(al.onset).toBeGreaterThan(0.3 / 0.008);
    expect(al.onset).toBeLessThan(0.5 / 0.008);
    expect(al.position).toBeGreaterThan(model.frames.length * 0.75);
    expect(al.running).toBeGreaterThan(85);
    expect(ms).toBeLessThan(audio * 0.5);
  });
});
