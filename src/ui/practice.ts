import { ITEMS } from "../content/items";
import { selectItem } from "../practice";
import { state, invalidate } from "../state";
import { $ } from "./dom";

const LAST = "pscope:item";

function renderItem(): void {
  const it = ITEMS[state.item];
  $("words").textContent = it.words; $("ipa").textContent = it.ipa; $("focus").textContent = it.focus; $("tip").textContent = it.tip;
  [...$("chips").children].forEach((c, i) => c.setAttribute("aria-pressed", String(i === state.item)));
  invalidate();
}

function choose(i: number): void {
  try { localStorage.setItem(LAST, ITEMS[i].id); } catch { /* noop */ }
  void selectItem(i);
  renderItem();
}

/** 練習する音の選択チップ */
export function initPractice(): void {
  ITEMS.forEach((it, i) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.id = "chip" + i;
    const w = document.createElement("span"); w.className = "w"; w.textContent = it.words; b.appendChild(w);
    b.onclick = () => choose(i);
    $("chips").appendChild(b);
  });
  let start = 0;
  try { const id = localStorage.getItem(LAST); const k = ITEMS.findIndex(x => x.id === id); if (k >= 0) start = k; } catch { /* noop */ }
  choose(start);
}
