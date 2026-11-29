import { ITEMS } from "../content/items";
import { on } from "../events";
import { drawHistory } from "../render/history";
import { devColor } from "../render/timeline";
import { PART_LABEL, type Part } from "../score/score";
import { state } from "../state";
import { best, clearHistory, history } from "../store/history";
import { $ } from "./dom";

const PARTS: Part[] = ["timbre", "consonant", "pitch", "rhythm"];
const ADVICE: Record<Part, string> = {
  timbre: "母音の響きがずれています。下段の点が、太い帯（お手本のフォルマント）から外れているところを見て、上の説明どおりに舌と唇の形を調整しましょう。",
  consonant: "子音がずれています。子音のザーという部分の高さ（どの周波数が濃いか）を、上段のお手本と見比べましょう。",
  pitch: "抑揚がずれています。下の「音の高さ」で、橙の線の上がり下がりを水色の線に合わせましょう。",
  rhythm: "長さ・リズムがずれています。上段のお手本と同じくらいの長さで、伸ばす音・短い音をまねましょう。",
};
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

let anim = 0;
function countUp(el: HTMLElement, to: number) {
  if (el.textContent === String(to)) return;
  cancelAnimationFrame(anim);
  if (reduced) { el.textContent = String(to); return; }
  const t0 = performance.now(), from = 0, dur = 450;
  const step = () => {
    const u = Math.min(1, (performance.now() - t0) / dur), e = 1 - (1 - u) ** 3;
    el.textContent = String(Math.round(from + (to - from) * e));
    if (u < 1) anim = requestAnimationFrame(step);
  };
  anim = requestAnimationFrame(step);
}

function render(): void {
  const it = ITEMS[state.item], list = history(it.id), r = state.result;
  const big = $("scoreBig"), delta = $("scoreDelta"), card = $("scoreCard");
  card.classList.toggle("live", false);
  const prev = list.length >= 2 ? list[list.length - 2].total : null;
  const prevBest = list.length >= 2 ? best(list.slice(0, -1)) : null;
  const fresh = !!r && list.length > 0 && list[list.length - 1].total === r.total && Date.now() - list[list.length - 1].t < 5000;
  if (r && r.total > 0) {
    countUp(big, r.total);
    big.style.color = devColor(1 - r.total / 100);
    if (fresh && prevBest !== null && r.total > prevBest) { delta.textContent = "自己ベスト更新"; delta.className = "delta best"; }
    else if (fresh && prev !== null) { const d = r.total - prev; delta.textContent = d > 0 ? `前回より +${d}` : d < 0 ? `前回より ${d}` : "前回と同じ"; delta.className = "delta" + (d > 0 ? " up" : ""); }
    else { delta.textContent = ""; delta.className = "delta"; }
  } else {
    cancelAnimationFrame(anim);
    big.textContent = "–"; big.style.color = ""; delta.textContent = ""; delta.className = "delta";
  }
  $("parts").innerHTML = PARTS.map(p => {
    const v = r?.parts[p] ?? null, wgt = it.weights[p];
    return `<li${v === null ? ' class="na"' : ""}><span class="pl">${PART_LABEL[p]}${wgt >= 0.4 ? '<b title="この音で重視する項目">重点</b>' : ""}</span>
      <span class="pb"><i style="width:${v === null ? 0 : Math.round(v)}%;background:${v === null ? "transparent" : devColor(1 - v / 100)}"></i></span>
      <span class="pv">${v === null ? "–" : Math.round(v)}</span></li>`;
  }).join("");
  let advice = "";
  if (r && r.total > 0) {
    const scored = PARTS.filter(p => r.parts[p] !== null).sort((a, b) => (r.parts[a]! - 100) * it.weights[a] - (r.parts[b]! - 100) * it.weights[b]);
    const worst = scored[0];
    advice = r.total >= 85 ? "よくできています。自己ベストを狙って、何度か続けてみましょう。" : worst ? ADVICE[worst] : "";
  } else if (!state.model) advice = "お手本を用意すると、録音するたびに点数が付きます。";
  $("advice").textContent = advice;
  const b = best(list);
  $("scoreMeta").textContent = list.length ? `${list.length} 回 · ベスト ${b}` : "";
  $<HTMLButtonElement>("histClear").hidden = !list.length;
  drawHistory($<HTMLCanvasElement>("hist"), list);
}

/** 録音中: お手本への追従から出した一致度を表示する (毎フレーム呼ばれる) */
let lastLive = "";
export function renderLiveScore(): void {
  const al = state.liveSlot === "you" ? state.aligner : null;
  const card = $("scoreCard");
  if (!al) { if (lastLive) { lastLive = ""; card.classList.remove("live"); } return; }
  card.classList.add("live");
  const v = al.running, s = al.smooth;
  const txt = Number.isNaN(v) ? "…" : String(Math.round(v));
  if (txt !== lastLive) { lastLive = txt; cancelAnimationFrame(anim); $("scoreBig").textContent = txt; $("scoreBig").style.color = ""; $("scoreDelta").textContent = "測定中"; $("scoreDelta").className = "delta"; }
  const meter = $("liveMeter").firstElementChild as HTMLElement;
  meter.style.width = `${Number.isNaN(s) ? 0 : Math.round(s * 100)}%`;
  meter.style.background = Number.isNaN(s) ? "transparent" : devColor(1 - s);
}

export function initScore(): void {
  on("score", render);
  on("takes", render);
  $("histClear").onclick = () => {
    if (confirm("この音の点数の記録を消します。よろしいですか？")) { clearHistory(ITEMS[state.item].id); render(); }
  };
  new ResizeObserver(() => drawHistory($<HTMLCanvasElement>("hist"), history(ITEMS[state.item].id))).observe($("hist"));
  render();
}
