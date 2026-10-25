import { Take } from "../dsp/take";
import { trimAndAnalyze } from "../dsp/analyze";
import { emit, setStatus } from "../events";
import { state, invalidate, type Slot } from "../state";
import { ensureCtx } from "./context";
import { stopPlay } from "./player";

// NOTE: ScriptProcessorNode は非推奨。将来は AudioWorklet に置き換える (docs/architecture.md 参照)
export async function startRec(slot: Slot, onStarted?: () => void): Promise<void> {
  if (state.live) return;
  stopPlay();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { setStatus("このブラウザではマイクが使えません。音声ファイルを読み込んでください。", true); return; }
  const ctx = ensureCtx(); let stream: MediaStream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
  catch {
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { setStatus("マイクを使えませんでした（許可されていないか、この環境では使えません）。音声ファイルを読み込んでください。", true); return; }
  }
  state.stream = stream; state.src = ctx.createMediaStreamSource(stream);
  state.node = ctx.createScriptProcessor(2048, 1, 1); const mute = ctx.createGain(); mute.gain.value = 0;
  state.live = new Take(ctx.sampleRate); state.liveSlot = slot; state.sel = slot;
  state.node.onaudioprocess = e => { if (state.live && state.live.push(e.inputBuffer.getChannelData(0))) stopRec(); };
  state.src.connect(state.node); state.node.connect(mute); mute.connect(ctx.destination);
  emit("recording");
  setStatus(slot === "you" ? "録音中… 発音したらもう一度押して停止（最長 8 秒）" : "お手本を録音中…");
  emit("takes");
  onStarted?.();
}

export function stopRec(): void {
  if (!state.live) return;
  const raw = state.live, slot = state.liveSlot!;
  state.live = null; state.liveSlot = null;
  try { state.node?.disconnect(); state.src?.disconnect(); } catch { /* 既に切断済み */ }
  state.stream?.getTracks().forEach(t => t.stop()); state.node = state.src = state.stream = null;
  emit("recording");
  raw.finish();
  if (raw.maxRms < 0.004) { setStatus("音がほとんど入っていません。マイクに近づいてもう一度。", true); invalidate(); emit("takes"); return; }
  const t = trimAndAnalyze(raw);
  if (slot === "you") state.you = t; else { state.model = t; state.modelLabel = state.ttsCapture ? "合成音声" : "録音"; }
  state.ttsCapture = false; state.sel = slot; emit("takes");
  const voiced = t.frames.filter(f => f.f0); const mf0 = voiced.length ? voiced.reduce((a, f) => a + f.f0, 0) / voiced.length : 0;
  setStatus(`録音完了 ${t.dur.toFixed(2)} 秒${mf0 ? ` · 平均の声の高さ ${Math.round(mf0)} Hz` : ""}`);
  invalidate();
}
