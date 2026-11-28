import { ITEMS } from "../content/items";
import { state, invalidate } from "../state";
import { $ } from "./dom";

function renderItem(): void {
  const it = ITEMS[state.item];
  $("words").textContent = it.words; $("ipa").textContent = it.ipa; $("focus").textContent = it.focus; $("tip").textContent = it.tip;
  [...$("chips").children].forEach((c, i) => c.setAttribute("aria-pressed", String(i === state.item)));
  invalidate();
}

/** 練習する音の選択チップ */
export function initPractice(): void {
  ITEMS.forEach((it, i) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.id = "chip" + i;
    const w = document.createElement("span"); w.className = "w"; w.textContent = it.words; b.appendChild(w);
    b.onclick = () => { state.item = i; renderItem(); };
    $("chips").appendChild(b);
  });
  renderItem();
}
