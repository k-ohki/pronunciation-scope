import { CONTRASTS } from "../content/contrasts";
import { rate, recommend, reset } from "../core/progress";
import { hasTTS, speak } from "../audio/speech";
import { esc, onKeys, pct } from "./dom";
import { progress, replace } from "./store";

function bar(r: number | null): string {
  const w = r === null ? 0 : Math.round(r * 100);
  return `<span class="meter${r === null ? " is-empty" : ""}"><i style="width:${w}%"></i></span>`;
}

export function renderHome(root: HTMLElement): void {
  onKeys(null);
  const next = recommend(progress, CONTRASTS.map(c => c.id));
  const rows = CONTRASTS.map(c => {
    const r = progress.contrasts[c.id];
    const [a, b] = c.pairs[0];
    const isNext = c.id === next;
    return `<li><a class="row${isNext ? " is-next" : ""}" href="#/c/${c.id}/${r ? "listen" : "tips"}">
      <span class="row-title">${esc(c.title)}</span>
      <span class="row-ex en">${esc(a)} / ${esc(b)}</span>
      <span class="row-stats">
        <span class="stat"><span class="stat-k">聞き分け</span>${bar(rate(r?.listen))}<span class="stat-v">${pct(rate(r?.listen))}</span></span>
        <span class="stat"><span class="stat-k">発音</span>${bar(rate(r?.speak))}<span class="stat-v">${pct(rate(r?.speak))}</span></span>
      </span>
      ${isNext ? `<span class="next-tag">次はこれ</span>` : ""}
    </a></li>`;
  }).join("");

  root.innerHTML = `
  <header class="hero">
    <h1>英語の音を、聞き分けて言い分ける</h1>
    <p class="lead">日本語話者がつまずきやすい10組の音を、<b>聞き分け → 発音 → 文</b>の順に練習します。</p>
    <div class="demo" role="group" aria-label="試しに聞く">
      <button type="button" class="demo-word en" data-say="right">right</button>
      <span class="demo-vs">と</span>
      <button type="button" class="demo-word en" data-say="light">light</button>
    </div>
    <p class="demo-note">${hasTTS ? "押すと読み上げます。違いが分かりにくければ、それが練習する価値のある音です。" : "このブラウザは読み上げに対応していません。"}</p>
  </header>
  <section>
    <h2 class="section-h">練習する音</h2>
    <ul class="rows">${rows}</ul>
  </section>
  <footer class="foot">
    <p>練習の記録はこの端末のブラウザにだけ保存されます。発音の判定はブラウザの音声認識を使います（Chrome では音声が Google のサーバーで処理されます）。</p>
    <button type="button" class="link" id="reset">記録を消す</button>
  </footer>`;

  root.querySelectorAll<HTMLButtonElement>("[data-say]").forEach(b =>
    b.addEventListener("click", () => void speak(b.dataset.say!, { rate: 0.85 })));
  root.querySelector("#reset")!.addEventListener("click", () => {
    if (confirm("練習の記録をすべて消します。よろしいですか？")) { replace(reset()); renderHome(root); }
  });
}
