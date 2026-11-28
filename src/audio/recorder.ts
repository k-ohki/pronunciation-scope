import { Take } from "../dsp/take";
import { trimAndAnalyze } from "../dsp/analyze";
import { emit, setStatus } from "../events";
import { state, invalidate, type Slot } from "../state";
import { ensureCtx } from "./context";
import { stopPlay } from "./player";

/** メインスレッドが忙しくても音が欠けないよう、取り込みは AudioWorklet 側で行う */
const WORKLET_SRC = `
class Cap extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(2048); this.n = 0; }
  process(inputs) {
    const c = inputs[0][0];
    if (c) for (let k = 0; k < c.length; k++) {
      this.b[this.n++] = c[k];
      if (this.n === 2048) { this.port.postMessage(this.b, [this.b.buffer]); this.b = new Float32Array(2048); this.n = 0; }
    }
    return true;
  }
}
registerProcessor("cap", Cap);`;

const loaded = new WeakSet<AudioContext>();
async function createCaptureNode(ctx: AudioContext, onChunk: (c: Float32Array) => void): Promise<AudioNode> {
  if (ctx.audioWorklet) {
    try {
      if (!loaded.has(ctx)) {
        const url = URL.createObjectURL(new Blob([WORKLET_SRC], { type: "text/javascript" }));
        await ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url); loaded.add(ctx);
      }
      const node = new AudioWorkletNode(ctx, "cap", { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: "explicit" });
      node.port.onmessage = e => onChunk(e.data as Float32Array);
      return node;
    } catch { /* ScriptProcessor にフォールバック */ }
  }
  const node = ctx.createScriptProcessor(2048, 1, 1);
  node.onaudioprocess = e => onChunk(new Float32Array(e.inputBuffer.getChannelData(0)));
  return node;
}

/** 停止後もしばらくマイクを開いたままにして、次の録音をすぐ始められるようにする */
const KEEP_MIC_MS = 30_000;
let releaseTimer: ReturnType<typeof setTimeout> | undefined;

function releaseMic(): void {
  clearTimeout(releaseTimer); releaseTimer = undefined;
  if (state.live) return;
  state.stream?.getTracks().forEach(t => t.stop()); state.stream = null;
}
document.addEventListener("visibilitychange", () => { if (document.hidden) releaseMic(); });

async function getMic(): Promise<MediaStream | null> {
  clearTimeout(releaseTimer); releaseTimer = undefined;
  if (state.stream && state.stream.getAudioTracks().some(t => t.readyState === "live")) return state.stream;
  try { return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
  catch {
    try { return await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { return null; }
  }
}

let starting = false;

export async function startRec(slot: Slot, onStarted?: () => void): Promise<void> {
  if (state.live || starting) return;
  starting = true;
  try { await begin(slot, onStarted); } finally { starting = false; }
}

async function begin(slot: Slot, onStarted?: () => void): Promise<void> {
  stopPlay();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { setStatus("このブラウザではマイクが使えません。音声ファイルを読み込んでください。", true); return; }
  const ctx = ensureCtx();
  const stream = await getMic();
  if (!stream) { setStatus("マイクを使えませんでした（許可されていないか、この環境では使えません）。音声ファイルを読み込んでください。", true); return; }
  if (state.live) return;
  state.stream = stream; state.src = ctx.createMediaStreamSource(stream);
  const live = new Take(ctx.sampleRate);
  const node = await createCaptureNode(ctx, c => { if (state.live === live && live.push(c)) stopRec(); });
  const mute = ctx.createGain(); mute.gain.value = 0;
  state.node = node; state.live = live; state.liveSlot = slot; state.sel = slot;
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
  try { if (state.node instanceof AudioWorkletNode) state.node.port.onmessage = null; state.node?.disconnect(); state.src?.disconnect(); } catch { /* 既に切断済み */ }
  state.node = state.src = null;
  releaseTimer = setTimeout(releaseMic, KEEP_MIC_MS);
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
