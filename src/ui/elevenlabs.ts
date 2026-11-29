import { listVoices, MODELS, ElevenLabsError } from "../audio/elevenlabs";
import { on, setStatus } from "../events";
import { generateModel, settings, updateSettings } from "../practice";
import { state } from "../state";
import { $ } from "./dom";

function fillVoices(list: { id: string; name: string }[]): void {
  const sel = $<HTMLSelectElement>("elVoice");
  const items = list.some(v => v.id === settings.voiceId) ? list : [{ id: settings.voiceId, name: settings.voiceName }, ...list];
  sel.innerHTML = "";
  for (const v of items) { const o = document.createElement("option"); o.value = v.id; o.textContent = v.name; sel.appendChild(o); }
  sel.value = settings.voiceId;
}

function render(): void {
  const has = !!settings.apiKey;
  const st = $("elState");
  st.textContent = has ? `${settings.voiceName} を使用` : "未設定";
  st.className = "meta" + (has ? " on" : "");
  const b = $<HTMLButtonElement>("elBtn");
  b.hidden = !has;
  b.disabled = state.generating || !!state.live;
  b.textContent = state.generating ? "生成中…" : "ElevenLabs";
}

/** ElevenLabs の設定欄とお手本の生成ボタン */
export function initElevenLabs(): void {
  const key = $<HTMLInputElement>("elKey"), model = $<HTMLSelectElement>("elModel"), voice = $<HTMLSelectElement>("elVoice");
  key.value = settings.apiKey;
  for (const m of MODELS) { const o = document.createElement("option"); o.value = m.id; o.textContent = m.label; model.appendChild(o); }
  model.value = settings.modelId;
  fillVoices([]);
  if (!settings.apiKey) $<HTMLDetailsElement>("elDetails").open = false;

  key.onchange = () => {
    const had = !!settings.apiKey;
    updateSettings({ apiKey: key.value.trim() });
    if (!had && settings.apiKey && !state.model) void generateModel();
  };
  model.onchange = () => updateSettings({ modelId: model.value });
  voice.onchange = () => updateSettings({ voiceId: voice.value, voiceName: voice.selectedOptions[0]?.textContent ?? voice.value });
  $("elVoices").onclick = async () => {
    if (!settings.apiKey) { setStatus("先に ElevenLabs の API キーを入力してください。", true); return; }
    try {
      const vs = await listVoices(settings.apiKey);
      fillVoices(vs.map(v => ({ id: v.voice_id, name: v.name + (v.labels?.accent ? `（${v.labels.accent}）` : "") })));
      setStatus(`${vs.length} 個の声を取得しました。`);
    } catch (e) {
      setStatus(e instanceof ElevenLabsError ? e.message : "声の一覧を取得できませんでした。", true);
    }
  };
  $("elBtn").onclick = () => void generateModel();
  on("takes", render);
  on("recording", render);
  render();
}
