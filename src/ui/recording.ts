import { startRec, stopRec } from "../audio/recorder";
import { captureTTS, hasTTS, speak } from "../audio/tts";
import { on } from "../events";
import { state } from "../state";
import { $ } from "./dom";

function renderRecUI(): void {
  const youLive = !!state.live && state.liveSlot === "you", modelLive = !!state.live && state.liveSlot === "model";
  $("recBtn").classList.toggle("on", youLive);
  $("recLabel").textContent = youLive ? "停止" : "録音";
  $("recModel").textContent = modelLive ? "■ 停止" : "● 録音";
}

const toggle = (slot: "you" | "model") => () => { if (state.live) stopRec(); else void startRec(slot); };

/** 録音ボタン・お手本の録音・合成音声・キーボードショートカット */
export function initRecording(): void {
  on("recording", renderRecUI);
  $("recBtn").onclick = toggle("you");
  $("recModel").onclick = toggle("model");
  if (!hasTTS) { $<HTMLButtonElement>("ttsBtn").disabled = true; $<HTMLButtonElement>("ttsRecBtn").disabled = true; }
  $("ttsBtn").onclick = () => speak();
  $("ttsRecBtn").onclick = captureTTS;
  document.addEventListener("keydown", e => {
    if (e.code === "Space" && !/INPUT|BUTTON|TEXTAREA/.test(document.activeElement?.tagName ?? "")) { e.preventDefault(); $("recBtn").click(); }
  });
}
