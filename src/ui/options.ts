import { state, invalidate, type AppState } from "../state";
import { $ } from "./dom";

function seg<K extends "mode" | "axis" | "voice">(id: string, key: K): void {
  const buttons = $(id).querySelectorAll("button");
  buttons.forEach(b => b.onclick = () => {
    state[key] = b.dataset.v as AppState[K];
    buttons.forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    invalidate();
  });
}

/** 表示モード・周波数軸・声の高さ・フォルマント表示の切り替え */
export function initOptions(): void {
  seg("segMode", "mode"); seg("segAxis", "axis"); seg("segVoice", "voice");
  $<HTMLInputElement>("showF").onchange = e => { state.showF = (e.target as HTMLInputElement).checked; invalidate(); };
}
