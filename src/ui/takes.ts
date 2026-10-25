import { play } from "../audio/player";
import { loadFile } from "../audio/file";
import { emit, on } from "../events";
import { state, invalidate } from "../state";
import { $ } from "./dom";

function updateMeta(): void {
  $("metaYou").textContent = state.you ? state.you.dur.toFixed(2) + " s" : "未録音";
  $("metaModel").textContent = state.model ? state.modelLabel + " · " + state.model.dur.toFixed(2) + " s" : "";
  $("stripYou").classList.toggle("sel", state.sel === "you"); $("stripModel").classList.toggle("sel", state.sel === "model");
  $<HTMLButtonElement>("playYou").disabled = !state.you; $<HTMLButtonElement>("swapBtn").disabled = !state.you;
  $<HTMLButtonElement>("playModel").disabled = !state.model;
  invalidate();
}

/** 「あなた」「お手本」ストリップ: 選択・再生・入れ替え・ファイル読み込み */
export function initTakes(): void {
  on("takes", updateMeta);
  const select = (slot: "you" | "model") => { state.sel = slot; emit("takes"); };
  $("miniYou").onclick = () => select("you");
  $("miniModel").onclick = () => select("model");
  $("playYou").onclick = () => { select("you"); play(state.you); };
  $("playModel").onclick = () => { select("model"); play(state.model); };
  $("swapBtn").onclick = () => {
    if (!state.you) return;
    state.model = state.you; state.modelLabel = "自分の録音"; state.you = null; state.sel = "model"; emit("takes");
  };
  const bindFile = (id: string, slot: "you" | "model") => {
    $<HTMLInputElement>(id).onchange = e => { const el = e.target as HTMLInputElement; void loadFile(el.files?.[0], slot); el.value = ""; };
  };
  bindFile("fileYou", "you"); bindFile("fileModel", "model");
  updateMeta();
}
