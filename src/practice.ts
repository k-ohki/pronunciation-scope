/** 練習の流れ: お手本の管理・録音中の追従と自動停止・採点と記録 */
import { ITEMS } from "./content/items";
import { HOP_SEC } from "./dsp/constants";
import { analyze, trimAndAnalyze } from "./dsp/analyze";
import type { Take } from "./dsp/take";
import { emit, setStatus } from "./events";
import { play } from "./audio/player";
import { setRecordedHandler, startRec, stopRec } from "./audio/recorder";
import { finalFeats, isVoice, noiseOf, onsetIndex, SPEECH_DB, takeFeats } from "./score/features";
import { scoreTakes } from "./score/score";
import { invalidate, state, type Slot } from "./state";
import { addAttempt } from "./store/history";
import { loadModel, saveModel, type ModelSource } from "./store/models";
import { ElevenLabsError, loadSettings, saveSettings, SAMPLE_RATE, synthesize, type Settings } from "./audio/elevenlabs";

const item = () => ITEMS[state.item];

/** お手本を差し替える。persist なら端末内に保存して次回も使う */
export function setModel(t: Take, label: string, persist = true, source: ModelSource | null = null): void {
  state.model = t; state.modelLabel = label; state.modelSource = source;
  finalFeats(t);
  if (persist) void saveModel(item().id, { sr: t.sr, x: t.x.slice(0, t.len), label, source: source ?? undefined });
  if (state.you) scoreNow(false); else { state.result = null; emit("score"); }
  emit("takes"); invalidate();
}

/** あなたの録音をお手本と比べる。record なら記録に残す */
export function scoreNow(record: boolean): void {
  const { you, model } = state;
  if (!you || !model) { state.result = null; emit("score"); return; }
  const r = scoreTakes(you, model, item().weights);
  state.result = r;
  if (record && r.total > 0) {
    const parts: Record<string, number> = {};
    for (const [k, v] of Object.entries(r.parts)) if (v !== null) parts[k] = Math.round(v);
    addAttempt(item().id, { t: Date.now(), total: r.total, parts });
  }
  emit("score"); invalidate();
}

function recorded(slot: Slot, t: Take): void {
  if (slot === "model") {
    setModel(t, state.ttsCapture ? "合成音声" : "録音");
    setStatus(`お手本を記録しました（${t.dur.toFixed(2)} 秒）。この端末に保存され、次回も使えます。`);
    return;
  }
  state.you = t; emit("takes");
  if (!state.model) { state.result = null; emit("score"); setStatus("録音しました。お手本を用意すると点数が出ます。"); return; }
  scoreNow(true);
  const r = state.result;
  setStatus(r && r.total > 0 ? `${r.total} 点。もう一度は Space、お手本を聞いてからなら Enter。` : "比べられる音が少なすぎました。はっきり、お手本と同じ語を言ってみてください。", !r || r.total === 0);
}
setRecordedHandler(recorded);

/** 録音中の毎フレーム処理: 特徴の追加・お手本への追従・無音での自動停止 */
export function tickLive(): void {
  const L = state.live;
  if (!L) return;
  const fs = takeFeats(L);
  const al = state.aligner;
  if (al) for (let i = al.map.length; i < fs.length; i++) al.push(fs[i]);
  if (state.ttsCapture) return;
  const onset = onsetIndex(fs);
  if (onset < 0) return;
  const noise = noiseOf(fs);
  let last = onset;
  for (let i = fs.length - 1; i > onset; i--) if (isVoice(fs[i], noise, 3)) { last = i; break; }
  const silent = (fs.length - 1 - last) * HOP_SEC, spoke = (last - onset) * HOP_SEC;
  // お手本の終わり近くまで来ていれば短い無音で止める。途中の区切り (beat … bit) では止めない
  const nearEnd = !!al && !!state.model && al.position >= modelSpeechEnd() - 6;
  if (spoke > 0.15 && silent > (nearEnd || !al ? 0.65 : 1.4)) stopRec();
}

let endCache: { t: Take | null; v: number } = { t: null, v: 0 };
function modelSpeechEnd(): number {
  if (endCache.t !== state.model) {
    const fs = state.model ? takeFeats(state.model) : [];
    let e = fs.length - 1; while (e > 0 && fs[e].level <= SPEECH_DB) e--;
    endCache = { t: state.model, v: e };
  }
  return endCache.v;
}

/** お手本を再生し、終わったらすぐ録音を始める */
export function follow(): void {
  if (state.live) return;
  if (!state.model) { setStatus("先にお手本を用意してください。", true); return; }
  state.sel = "you"; emit("takes");
  setStatus("お手本を再生中… 終わるとすぐ録音が始まります");
  play(state.model, () => void startRec("you"));
}

export function toggleRec(slot: Slot): void {
  if (state.live) stopRec(); else void startRec(slot);
}

let loading = 0;
/** 練習項目を切り替え、保存してあるお手本を読み込む */
export async function selectItem(i: number): Promise<void> {
  if (state.live) stopRec();
  state.item = i; state.you = null; state.model = null; state.result = null; state.modelLabel = ""; state.modelSource = null; state.sel = "model";
  emit("takes"); emit("score"); invalidate();
  const my = ++loading;
  const m = await loadModel(ITEMS[i].id);
  if (my !== loading) return;
  const s = settings;
  // ElevenLabs のお手本で、今の声・モデルと違うものは作り直す (キャッシュにあれば API は呼ばない)
  const stale = !!m?.source && !!s.apiKey && (m.source.voiceId !== s.voiceId || m.source.modelId !== s.modelId);
  if (m && !stale) {
    const raw = analyze(m.x, m.sr), t = raw.maxRms > 0.002 ? trimAndAnalyze(raw) : raw;
    setModel(t, m.label, false, m.source ?? null);
    setStatus(`保存してあるお手本（${m.label}）を読み込みました。Enter で聞いてまねる、Space で録音。`);
  } else if (s.apiKey) {
    await generateModel();
  } else {
    setStatus("この音のお手本がまだありません。ElevenLabs を設定するか、「合成音声をお手本に録る」・ネイティブ音声のファイルで用意してください。");
  }
}

/* ───── ElevenLabs ───── */

export let settings: Settings = loadSettings();

/** 設定を変える。声・モデルが変わり、今のお手本が ElevenLabs 製なら作り直す */
export function updateSettings(next: Partial<Settings>): void {
  const before = settings;
  settings = { ...settings, ...next };
  saveSettings(settings);
  const changed = before.voiceId !== settings.voiceId || before.modelId !== settings.modelId;
  if (changed && settings.apiKey && (state.modelSource || !state.model)) void generateModel();
  emit("takes");
}

/** 今の項目のお手本を ElevenLabs で用意する。端末内のキャッシュにあれば API は呼ばない */
export async function generateModel(): Promise<void> {
  if (state.generating) return;
  const it = item(), s = settings;
  state.generating = true; emit("takes");
  setStatus(`ElevenLabs のお手本を用意しています…（${s.voiceName}）`);
  try {
    const { x, fromCache } = await synthesize(it.say, s);
    if (item() !== it) return;
    const raw = analyze(x, SAMPLE_RATE), t = raw.maxRms > 0.002 ? trimAndAnalyze(raw) : raw;
    setModel(t, `ElevenLabs · ${s.voiceName}`, true, { kind: "elevenlabs", voiceId: s.voiceId, modelId: s.modelId });
    setStatus(fromCache
      ? `ElevenLabs のお手本を端末内の保存分から読み込みました（API は使っていません）。Enter で聞いてまねる。`
      : `ElevenLabs でお手本を作りました（${s.voiceName}）。端末内に保存したので、次からは API を使いません。`);
  } catch (e) {
    setStatus(e instanceof ElevenLabsError ? e.message : "ElevenLabs のお手本を作れませんでした。", true);
  } finally {
    state.generating = false; emit("takes");
  }
}

/** 今の録音をお手本にする */
export function promoteYou(): void {
  if (!state.you) return;
  const t = state.you; state.you = null;
  setModel(t, "自分の録音");
  state.sel = "model"; emit("takes");
}
