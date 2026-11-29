import { MAX_SEC } from "../dsp/constants";
import { analyze, trimAndAnalyze } from "../dsp/analyze";
import { emit, setStatus } from "../events";
import { setModel, scoreNow } from "../practice";
import { state, invalidate, type Slot } from "../state";
import { ensureCtx } from "./context";

export async function loadFile(file: File | undefined, slot: Slot): Promise<void> {
  if (!file) return;
  try {
    const ctx = ensureCtx(); const ab = await file.arrayBuffer(); const buf = await ctx.decodeAudioData(ab);
    const n = Math.min(buf.length, Math.floor(buf.sampleRate * MAX_SEC)), x = new Float32Array(n);
    for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) x[i] += d[i] / buf.numberOfChannels; }
    const raw = analyze(x, buf.sampleRate), t = raw.maxRms > 0.002 ? trimAndAnalyze(raw) : raw;
    state.sel = slot;
    if (slot === "you") { state.you = t; scoreNow(false); } else setModel(t, file.name);
    emit("takes"); invalidate();
    setStatus(`${file.name} を読み込みました（${t.dur.toFixed(2)} 秒${buf.length > n ? "・先頭 8 秒のみ" : ""}）`);
  } catch { setStatus("このファイルは読み込めませんでした。WAV / MP3 / M4A などの音声ファイルを選んでください。", true); }
}
