import { describe, expect, it } from "vitest";
import { getFFT } from "../src/dsp/fft";
import { analyze, trimAndAnalyze } from "../src/dsp/analyze";
import { synthDemo } from "../src/dsp/synth";
import { HOP_SEC } from "../src/dsp/constants";

describe("fft", () => {
  it("正弦波のピークが正しいビンに立つ", () => {
    const N = 256, k = 16, re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = Math.sin(2 * Math.PI * k * i / N);
    getFFT(N)(re, im);
    let best = 0, bi = 0;
    for (let i = 0; i < N / 2; i++) { const m = Math.hypot(re[i], im[i]); if (m > best) { best = m; bi = i; } }
    expect(bi).toBe(k);
  });
});

describe("analyze", () => {
  it("純音の f0 を推定する", () => {
    const sr = 16000, x = new Float32Array(sr);
    for (let i = 0; i < x.length; i++) x[i] = 0.5 * Math.sin(2 * Math.PI * 200 * i / sr);
    const t = analyze(x, sr);
    const f0s = t.frames.map(f => f.f0).filter(Boolean);
    expect(f0s.length).toBeGreaterThan(50);
    const mean = f0s.reduce((a, b) => a + b, 0) / f0s.length;
    expect(mean).toBeGreaterThan(190);
    expect(mean).toBeLessThan(210);
  });

  it("無音の前後を削る", () => {
    const sr = 16000, x = new Float32Array(sr * 2);
    for (let i = sr * 0.8; i < sr * 1.2; i++) x[i] = 0.5 * Math.sin(2 * Math.PI * 180 * i / sr);
    const trimmed = trimAndAnalyze(analyze(x, sr));
    expect(trimmed.dur).toBeLessThan(0.8);
    expect(trimmed.dur).toBeGreaterThan(0.4);
  });

  it("無音削除は再解析せず、元のフレームをそのまま使う", () => {
    const sr = 16000, x = new Float32Array(sr * 2);
    for (let i = sr * 0.8; i < sr * 1.2; i++) x[i] = 0.5 * Math.sin(2 * Math.PI * 180 * i / sr);
    const raw = analyze(x, sr), t = trimAndAnalyze(raw), off = raw.frames.indexOf(t.frames[0]);
    expect(off).toBeGreaterThan(0);
    expect(t.len).toBe(Math.min(raw.len, (off + t.frames.length) * raw.hopSamples) - off * raw.hopSamples);
    expect(t.x[0]).toBe(raw.x[off * raw.hopSamples]);
    expect(t.maxRms).toBe(raw.maxRms);
  });
});

describe("synthDemo", () => {
  const t = synthDemo();
  const at = (s: number) => t.frames[Math.round(s / HOP_SEC)];

  it("ピッチが 215 → 170 Hz 付近で下降する", () => {
    expect(at(0.2).f0).toBeGreaterThan(180);
    expect(at(1.4).f0).toBeLessThan(at(0.2).f0);
  });

  it("i の区間は F1 が低く F2 が高い、ɑ は F1 が高い", () => {
    const i = at(0.2).F!, a = at(0.8).F!;
    expect(i).not.toBeNull(); expect(a).not.toBeNull();
    expect(i[0]).toBeLessThan(a[0]);
    expect(i[1]).toBeGreaterThan(a[1]);
  });
});
