import { Take } from "../dsp/take";
import { trimAndAnalyze } from "../dsp/analyze";
import { emit, setStatus } from "../events";
import { state, invalidate, type Slot } from "../state";
import { OnlineAligner } from "../score/align";
import { takeFeats } from "../score/features";

/** 録音が終わったときの受け取り先 (practice が登録する) */
let onRecorded: (slot: Slot, t: Take) => void = () => {};
export function setRecordedHandler(fn: (slot: Slot, t: Take) => void): void { onRecorded = fn; }
import { ensureCtx } from "./context";
import { stopPlay } from "./player";

/**
 * メインスレッドが忙しくても音が欠けないよう、取り込みは AudioWorklet 側で行う。
 * 512 サンプル (48 kHz で約 11 ms) ごとに送り、表示の遅れを小さくする。
 */
const CHUNK = 512;
const WORKLET_SRC = `
class Cap extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(${CHUNK}); this.n = 0; }
  process(inputs) {
    const c = inputs[0][0];
    if (c) for (let k = 0; k < c.length; k++) {
      this.b[this.n++] = c[k];
      if (this.n === ${CHUNK}) { this.port.postMessage(this.b, [this.b.buffer]); this.b = new Float32Array(${CHUNK}); this.n = 0; }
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
  const node = ctx.createScriptProcessor(1024, 1, 1);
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
  state.aligner = slot === "you" && state.model ? new OnlineAligner(takeFeats(state.model)) : null;
  if (slot === "you") { state.result = null; emit("score"); }
  state.src.connect(state.node); state.node.connect(mute); mute.connect(ctx.destination);
  emit("recording");
  setStatus(slot === "you" ? "録音中… 言い終わって少し黙ると自動で止まります（最長 8 秒）" : "お手本を録音中…");
  emit("takes");
  onStarted?.();
}

export function stopRec(): void {
  if (!state.live) return;
  const raw = state.live, slot = state.liveSlot!;
  state.live = null; state.liveSlot = null; state.aligner = null;
  try { if (state.node instanceof AudioWorkletNode) state.node.port.onmessage = null; state.node?.disconnect(); state.src?.disconnect(); } catch { /* 既に切断済み */ }
  state.node = state.src = null;
  releaseTimer = setTimeout(releaseMic, KEEP_MIC_MS);
  emit("recording");
  raw.finish();
  if (raw.maxRms < 0.004) { state.ttsCapture = false; setStatus("音がほとんど入っていません。マイクに近づいてもう一度。", true); invalidate(); emit("takes"); emit("score"); return; }
  const t = trimAndAnalyze(raw);
  state.sel = slot;
  onRecorded(slot, t);
  state.ttsCapture = false;
  invalidate();
}
