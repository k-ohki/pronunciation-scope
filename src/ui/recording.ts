import { captureTTS, hasTTS, speak } from "../audio/tts";
import { on } from "../events";
import { follow, toggleRec } from "../practice";
import { state } from "../state";
import { $ } from "./dom";

function renderRecUI(): void {
  const youLive = !!state.live && state.liveSlot === "you", modelLive = !!state.live && state.liveSlot === "model";
  $("recBtn").classList.toggle("on", youLive);
  $("recLabel").textContent = youLive ? "停止" : "録音";
  $("recModel").textContent = modelLive ? "■ 停止" : "● 録音";
  $<HTMLButtonElement>("followBtn").disabled = !!state.live || !state.model;
}

/** 録音ボタン・聞いてまねる・合成音声・キーボードショートカット */
export function initRecording(): void {
  on("recording", renderRecUI);
  on("takes", renderRecUI);
  $("recBtn").onclick = () => toggleRec("you");
  $("recModel").onclick = () => toggleRec("model");
  $("followBtn").onclick = follow;
  if (!hasTTS) { $<HTMLButtonElement>("ttsBtn").disabled = true; $<HTMLButtonElement>("ttsRecBtn").disabled = true; }
  $("ttsBtn").onclick = () => speak();
  $("ttsRecBtn").onclick = captureTTS;
  document.addEventListener("keydown", e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = document.activeElement?.tagName ?? "";
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    if (e.code === "Space" && tag !== "BUTTON") { e.preventDefault(); toggleRec("you"); }
    else if (e.key === "Enter" && tag !== "BUTTON") { e.preventDefault(); follow(); }
  });
  renderRecUI();
}
