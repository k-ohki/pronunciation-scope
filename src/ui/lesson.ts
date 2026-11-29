import type { Contrast } from "../content/contrasts";
import { alignSentence, judgeWord, type WordJudgement } from "../core/judge";
import { buildQuiz, shuffle, type Question } from "../core/quiz";
import { rate, weakWords } from "../core/progress";
import { hasTTS, speak, speakSame, wait } from "../audio/speech";
import { errorMessage, hasRecognition, listenOnce, RecognitionError, stopListening } from "../audio/recognize";
import { hasRecorder, playUrl, startRecording, type Recording } from "../audio/recorder";
import { $, esc, onKeys, pct } from "./dom";
import { progress, track } from "./store";

export type Tab = "tips" | "listen" | "speak" | "sentences";

const TAB_LABEL: Record<Tab, string> = { tips: "コツ", listen: "聞き分け", speak: "発音", sentences: "文で練習" };
const QUIZ_LEN = 10;

/** 画面が切り替わったら古い非同期処理の結果を捨てるための世代番号 */
let gen = 0;

export function renderLesson(root: HTMLElement, c: Contrast, tab: Tab): void {
  gen++;
  stopListening();
  const tabs = (Object.keys(TAB_LABEL) as Tab[]).map(t =>
    `<a href="#/c/${c.id}/${t}" class="tab"${t === tab ? ' aria-current="page"' : ""}>${TAB_LABEL[t]}</a>`).join("");
  root.innerHTML = `
  <header class="lesson-head">
    <a class="back" href="#/">一覧へ</a>
    <h1>${esc(c.title)}</h1>
  </header>
  <nav class="tabs" aria-label="練習のしかた">${tabs}</nav>
  <main id="pane" class="pane"></main>`;
  const pane = $("#pane", root);
  ({ tips, listen, speak: speakPane, sentences })[tab](pane, c);
}

/* ───────────── コツ ───────────── */

function tips(pane: HTMLElement, c: Contrast): void {
  onKeys(null);
  const card = (i: 0 | 1) => {
    const s = c.sounds[i];
    const words = c.pairs.slice(0, 4).map(p => `<button type="button" class="chip en" data-say="${esc(p[i])}">${esc(p[i])}</button>`).join("");
    return `<article class="sound sound-${i}">
      <h2><span class="sound-label">${esc(s.label)}</span> <span class="ipa">${esc(s.ipa)}</span></h2>
      <ol class="how">${s.how.map(h => `<li>${esc(h)}</li>`).join("")}</ol>
      <div class="chips">${words}</div>
    </article>`;
  };
  pane.innerHTML = `
    <div class="sounds">${card(0)}${card(1)}</div>
    <aside class="trap"><h3>日本語話者がやりがちなこと</h3><p>${esc(c.trap)}</p></aside>
    <section class="steps">
      <h3>練習の順番</h3>
      <ol>
        <li><b>聞き分け</b>で、2つの音を耳で区別できるようにする。聞き分けられない音は言い分けられません。</li>
        <li><b>発音</b>で1語ずつ言い、狙った語として伝わるか確かめる。</li>
        <li><b>文で練習</b>で、文の中でも崩れないようにする。</li>
      </ol>
      <a class="btn primary" href="#/c/${c.id}/listen">聞き分けをはじめる</a>
    </section>`;
  pane.querySelectorAll<HTMLButtonElement>("[data-say]").forEach(b =>
    b.addEventListener("click", () => void speak(b.dataset.say!, { rate: 0.85 })));
}

/* ───────────── 聞き分け ───────────── */

function listen(pane: HTMLElement, c: Contrast): void {
  const my = gen;
  const r = progress.contrasts[c.id];
  if (!hasTTS) {
    pane.innerHTML = `<p class="notice">このブラウザは読み上げに対応していないため、聞き分けを使えません。Chrome・Edge・Safari で開いてください。</p>`;
    return;
  }
  const intro = () => {
    onKeys(e => { if (e.key === "Enter") { e.preventDefault(); start(); } });
    pane.innerHTML = `
      <div class="intro">
        <p>読み上げられた語が<b>どちらだったか</b>を選びます。全${QUIZ_LEN}問。毎回、声と速さが変わります。いろいろな声で聞くほど、耳が音の違いそのものを覚えます。</p>
        <p class="sub">これまでの正答率 ${pct(rate(r?.listen))}${r?.listen.n ? `（${r.listen.n}問）` : ""}</p>
        <button type="button" class="btn primary" id="go">はじめる</button>
      </div>`;
    $("#go", pane).addEventListener("click", start);
  };

  const start = () => {
    const qs = buildQuiz(c, QUIZ_LEN, Math.random, weakWords(progress, c.pairs.flat()));
    const results: { q: Question; ok: boolean }[] = [];
    let i = 0;
    let answered = false;

    const show = () => {
      if (my !== gen) return;
      const q = qs[i];
      answered = false;
      const dots = qs.map((_, k) => `<i class="${k < results.length ? (results[k].ok ? "ok" : "ng") : k === i ? "now" : ""}"></i>`).join("");
      pane.innerHTML = `
        <div class="quiz">
          <div class="quiz-top"><span class="count">${i + 1} / ${qs.length}</span><span class="dots" aria-hidden="true">${dots}</span></div>
          <p class="ask">どちらに聞こえましたか？</p>
          <div class="picks">
            ${[0, 1].map(k => `<button type="button" class="pick" data-k="${k}">
              <span class="pick-word en">${esc(q.pair[k])}</span>
              <span class="pick-sound">${esc(c.sounds[k].label)}<kbd>${k + 1}</kbd></span>
            </button>`).join("")}
          </div>
          <div class="quiz-actions">
            <button type="button" class="btn" id="again">もう一度聞く <kbd>R</kbd></button>
          </div>
          <div class="feedback" id="fb" aria-live="polite"></div>
        </div>`;
      pane.querySelectorAll<HTMLButtonElement>(".pick").forEach(b =>
        b.addEventListener("click", () => choose(Number(b.dataset.k) as 0 | 1)));
      $("#again", pane).addEventListener("click", () => void speakSame(q.pair[q.answer]));
      onKeys(e => {
        if (!answered && (e.key === "1" || e.key === "ArrowLeft")) choose(0);
        else if (!answered && (e.key === "2" || e.key === "ArrowRight")) choose(1);
        else if (e.key === "r" || e.key === "R") void speakSame(q.pair[q.answer]);
        else if (answered && e.key === "Enter") { e.preventDefault(); next(); }
      });
      void wait(250).then(() => { if (my === gen) void speak(q.pair[q.answer], { vary: true }); });
    };

    const choose = (k: 0 | 1) => {
      if (answered) return;
      answered = true;
      const q = qs[i];
      const ok = k === q.answer;
      results.push({ q, ok });
      track(c.id, "listen", q.pair[q.answer], ok);
      pane.querySelectorAll(".dots i")[i]?.setAttribute("class", ok ? "ok" : "ng");
      pane.querySelectorAll<HTMLButtonElement>(".pick").forEach(b => {
        const bk = Number(b.dataset.k);
        b.disabled = true;
        if (bk === q.answer) b.classList.add("is-answer");
        else if (bk === k) b.classList.add("is-wrong");
      });
      const ans = q.pair[q.answer], oth = q.pair[1 - q.answer];
      $("#fb", pane).innerHTML = `
        <p class="verdict ${ok ? "ok" : "ng"}">${ok ? "正解" : "不正解"}。読み上げたのは <span class="en">${esc(ans)}</span>（${esc(c.sounds[q.answer].label)}）でした。</p>
        <div class="row-btns">
          <button type="button" class="btn" id="cmp">聞き比べる</button>
          <button type="button" class="btn primary" id="next">${i + 1 < qs.length ? "次へ" : "結果を見る"} <kbd>Enter</kbd></button>
        </div>`;
      $("#cmp", pane).addEventListener("click", async () => {
        await speakSame(ans); await wait(350); await speakSame(oth); await wait(350); await speakSame(ans);
      });
      $("#next", pane).addEventListener("click", next);
      $<HTMLButtonElement>("#next", pane).focus();
    };

    const next = () => {
      i++;
      if (i < qs.length) show(); else finish();
    };

    const finish = () => {
      const ok = results.filter(x => x.ok).length;
      const missed = results.filter(x => !x.ok);
      onKeys(e => { if (e.key === "Enter") { e.preventDefault(); start(); } });
      const msg = ok === qs.length ? "全問正解です。発音の練習に進みましょう。"
        : ok >= qs.length * 0.8 ? "よく聞き分けられています。間違えた語を聞き直してから発音へ進むのがおすすめです。"
        : "まだ2つの音が同じに聞こえているようです。この段階を何回か繰り返しましょう。数日続けると変わってきます。";
      pane.innerHTML = `
        <div class="result">
          <p class="score"><b>${ok}</b> / ${qs.length}</p>
          <p>${msg}</p>
          ${missed.length ? `<h3>間違えた語</h3><ul class="missed">${missed.map(({ q }) => `
            <li><button type="button" class="chip en" data-say="${esc(q.pair[q.answer])}">${esc(q.pair[q.answer])}</button>
            <span class="vs">と聞き間違えた</span>
            <button type="button" class="chip en" data-say="${esc(q.pair[1 - q.answer])}">${esc(q.pair[1 - q.answer])}</button></li>`).join("")}</ul>` : ""}
          <div class="row-btns">
            <button type="button" class="btn" id="redo">もう一度 <kbd>Enter</kbd></button>
            <a class="btn primary" href="#/c/${c.id}/speak">発音へ進む</a>
          </div>
        </div>`;
      pane.querySelectorAll<HTMLButtonElement>("[data-say]").forEach(b =>
        b.addEventListener("click", () => void speak(b.dataset.say!, { rate: 0.85 })));
      $("#redo", pane).addEventListener("click", start);
    };

    show();
  };

  intro();
}

/* ───────────── 発音（1語） ───────────── */

interface Attempt { alts: string[]; url: string | null }

/** 録音と音声認識を同時に行う。録音に失敗しても認識だけは続ける */
async function attempt(): Promise<Attempt> {
  let rec: Recording | null = null;
  if (hasRecorder) { try { rec = await startRecording(); } catch { rec = null; } }
  try {
    const alts = await listenOnce();
    const url = rec ? await rec.stop() : null;
    return { alts, url };
  } catch (e) {
    if (rec) await rec.stop();
    throw e;
  }
}

function speakPane(pane: HTMLElement, c: Contrast): void {
  const my = gen;
  let side: 0 | 1 | 2 = 2; // 2 = 両方
  let deck: { word: string; other: string; k: 0 | 1 }[] = [];
  let cur = deck[0];
  let busy = false;
  let lastUrl: string | null = null;
  const session = { ok: 0, n: 0 };

  const refill = () => {
    const items = c.pairs.flatMap(p => ([0, 1] as const).filter(k => side === 2 || k === side)
      .map(k => ({ word: p[k], other: p[1 - k], k })));
    deck = shuffle(items);
  };
  const draw = () => { if (!deck.length) refill(); cur = deck.pop()!; lastUrl = null; render(); };

  const render = () => {
    if (my !== gen) return;
    const s = c.sounds[cur.k];
    pane.innerHTML = `
      <div class="speak">
        <div class="seg" role="group" aria-label="練習する音">
          ${([0, 1, 2] as const).map(v => `<button type="button" data-side="${v}" aria-pressed="${side === v}">${v === 2 ? "両方" : esc(c.sounds[v].label)}</button>`).join("")}
        </div>
        <div class="target">
          <p class="target-word en">${esc(cur.word)}</p>
          <p class="target-sub">${esc(s.label)} <span class="ipa">${esc(s.ipa)}</span> で。<span class="en">${esc(cur.other)}</span> に聞こえないように</p>
        </div>
        <div class="row-btns center">
          <button type="button" class="btn" id="model">お手本を聞く</button>
          <button type="button" class="btn rec" id="say"${hasRecognition ? "" : " disabled"}><span class="dot"></span><span id="sayLabel">話す</span> <kbd>Space</kbd></button>
        </div>
        <div class="feedback" id="fb" aria-live="polite">${hasRecognition ? "" : `<p class="notice">このブラウザは音声認識に対応していないため、判定ができません。Chrome・Edge・Safari で開いてください。</p>`}</div>
        <p class="session">${session.n ? `このセッション ${session.ok} / ${session.n} 語が伝わりました` : "「話す」を押してから、1語だけはっきり言ってください。"}</p>
      </div>`;
    pane.querySelectorAll<HTMLButtonElement>("[data-side]").forEach(b => b.addEventListener("click", () => {
      side = Number(b.dataset.side) as 0 | 1 | 2; refill(); draw();
    }));
    $("#model", pane).addEventListener("click", () => void speak(cur.word, { rate: 0.85 }));
    $("#say", pane).addEventListener("click", go);
    onKeys(e => {
      if (e.key === " ") { e.preventDefault(); go(); }
      else if (e.key === "Enter" && !busy && session.n) { e.preventDefault(); draw(); }
    });
  };

  const go = async () => {
    if (busy) { stopListening(); return; }
    busy = true;
    const btn = $("#say", pane), label = $("#sayLabel", pane), fb = $("#fb", pane);
    btn.classList.add("is-live"); label.textContent = "聞いています…";
    fb.innerHTML = "";
    try {
      const { alts, url } = await attempt();
      if (my !== gen) return;
      lastUrl = url;
      const j = judgeWord(alts, cur.word, cur.other);
      if (j.verdict !== "unclear") {
        session.n++; if (j.verdict === "correct") session.ok++;
        track(c.id, "speak", cur.word, j.verdict === "correct");
      }
      showVerdict(j);
    } catch (e) {
      if (my !== gen) return;
      fb.innerHTML = `<p class="notice">${esc(errorMessage(e instanceof RecognitionError ? e.code : "unknown"))}</p>`;
    } finally {
      busy = false;
      if (my === gen) { btn.classList.remove("is-live"); label.textContent = "もう一度話す"; }
    }
  };

  const showVerdict = (j: WordJudgement) => {
    const s = c.sounds[cur.k], o = c.sounds[1 - cur.k];
    const heard = esc(j.heard || "（無音）");
    const body = j.verdict === "correct"
      ? `<p class="verdict ok"><span class="en">${esc(cur.word)}</span> と伝わりました。</p>`
      : j.verdict === "confused"
        ? `<p class="verdict ng"><span class="en">${esc(cur.other)}</span> と聞こえました。${esc(o.label)} の音になっています。</p>
           <div class="hint"><h3>${esc(s.label)} の出し方</h3><ol>${s.how.map(h => `<li>${esc(h)}</li>`).join("")}</ol></div>`
        : `<p class="verdict mid">「<span class="en">${heard}</span>」と聞こえました。語そのものが伝わっていません。ゆっくり、1語だけ言ってみてください。</p>`;
    $("#fb", pane).innerHTML = `${body}
      <div class="row-btns">
        ${lastUrl ? `<button type="button" class="btn" id="me">自分の声を聞く</button>
        <button type="button" class="btn" id="ab">お手本と交互に聞く</button>` : ""}
        <button type="button" class="btn primary" id="nx">次の語 <kbd>Enter</kbd></button>
      </div>`;
    const sesEl = pane.querySelector(".session");
    if (sesEl) sesEl.textContent = `このセッション ${session.ok} / ${session.n} 語が伝わりました`;
    if (lastUrl) {
      const url = lastUrl;
      $("#me", pane).addEventListener("click", () => void playUrl(url));
      $("#ab", pane).addEventListener("click", async () => {
        await speak(cur.word, { rate: 0.85 }); await wait(300); await playUrl(url);
      });
    }
    $("#nx", pane).addEventListener("click", draw);
  };

  draw();
}

/* ───────────── 文で練習 ───────────── */

function sentences(pane: HTMLElement, c: Contrast): void {
  const my = gen;
  let sel = 0;
  let busy = false;
  let lastUrl: string | null = null;

  const render = () => {
    if (my !== gen) return;
    const s = c.sentences[sel];
    pane.innerHTML = `
      <div class="sent">
        <ul class="sent-list">${c.sentences.map((x, k) => `<li><button type="button" class="sent-item en" data-k="${k}" aria-pressed="${k === sel}">${esc(x.text)}</button></li>`).join("")}</ul>
        <div class="sent-main">
          <p class="sent-text en" id="st">${esc(s.text)}</p>
          <div class="row-btns center">
            <button type="button" class="btn" id="slow">ゆっくり聞く</button>
            <button type="button" class="btn" id="norm">普通の速さで聞く</button>
            <button type="button" class="btn rec" id="say"${hasRecognition ? "" : " disabled"}><span class="dot"></span><span id="sayLabel">読む</span> <kbd>Space</kbd></button>
          </div>
          <div class="feedback" id="fb" aria-live="polite">${hasRecognition ? "" : `<p class="notice">このブラウザは音声認識に対応していないため、判定ができません。</p>`}</div>
        </div>
        <section class="steps">
          <h3>シャドーイングのやり方</h3>
          <ol>
            <li>ゆっくり聞いて、${esc(c.sounds[0].label)} と ${esc(c.sounds[1].label)} がどこにあるか確かめる。</li>
            <li>普通の速さで聞きながら、少し遅れて声を重ねる。</li>
            <li>「読む」で1文を読み、伝わらなかった語（赤）を1語ずつ「発音」で練習する。</li>
          </ol>
        </section>
      </div>`;
    pane.querySelectorAll<HTMLButtonElement>(".sent-item").forEach(b =>
      b.addEventListener("click", () => { sel = Number(b.dataset.k); lastUrl = null; render(); }));
    $("#slow", pane).addEventListener("click", () => void speak(s.text, { rate: 0.7 }));
    $("#norm", pane).addEventListener("click", () => void speak(s.text, { rate: 1 }));
    $("#say", pane).addEventListener("click", go);
    onKeys(e => { if (e.key === " ") { e.preventDefault(); go(); } });
  };

  const go = async () => {
    if (busy) { stopListening(); return; }
    busy = true;
    const s = c.sentences[sel];
    const btn = $("#say", pane), label = $("#sayLabel", pane), fb = $("#fb", pane);
    btn.classList.add("is-live"); label.textContent = "聞いています…";
    fb.innerHTML = "";
    try {
      const { alts, url } = await attempt();
      if (my !== gen) return;
      lastUrl = url;
      const best = alts.map(a => ({ a, r: alignSentence(s.text, a) })).sort((x, y) => y.r.score - x.r.score)[0];
      $("#st", pane).innerHTML = best.r.words.map(w => `<span class="${w.ok ? "w-ok" : "w-ng"}">${esc(w.word)}</span>`).join(" ");
      const miss = best.r.words.filter(w => !w.ok).length;
      fb.innerHTML = `
        <p class="verdict ${miss ? (best.r.score >= 0.6 ? "mid" : "ng") : "ok"}">${miss ? `${best.r.words.length}語中 ${miss}語が伝わっていません（赤）。` : "全部の語が伝わりました。"}</p>
        <p class="heard">聞き取り結果：<span class="en">${esc(alts[0] ?? "")}</span></p>
        ${lastUrl ? `<div class="row-btns"><button type="button" class="btn" id="me">自分の声を聞く</button><button type="button" class="btn" id="ab">お手本と交互に聞く</button></div>` : ""}`;
      if (lastUrl) {
        const u = lastUrl;
        $("#me", pane).addEventListener("click", () => void playUrl(u));
        $("#ab", pane).addEventListener("click", async () => { await speak(s.text, { rate: 0.9 }); await wait(300); await playUrl(u); });
      }
    } catch (e) {
      if (my !== gen) return;
      fb.innerHTML = `<p class="notice">${esc(errorMessage(e instanceof RecognitionError ? e.code : "unknown"))}</p>`;
    } finally {
      busy = false;
      if (my === gen) { btn.classList.remove("is-live"); label.textContent = "もう一度読む"; }
    }
  };

  render();
}
