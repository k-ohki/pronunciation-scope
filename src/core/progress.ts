/** 学習記録。ブラウザの localStorage に保存（端末の外には出ない） */
export interface Tally { ok: number; n: number }
export interface ContrastRecord { listen: Tally; speak: Tally; last: number }
export interface Progress {
  v: 1;
  contrasts: Record<string, ContrastRecord>;
  /** 語ごとの間違い回数 */
  misses: Record<string, number>;
}

const KEY = "pronunciation-trainer:v1";

export function empty(): Progress {
  return { v: 1, contrasts: {}, misses: {} };
}

function rec(p: Progress, id: string): ContrastRecord {
  return (p.contrasts[id] ??= { listen: { ok: 0, n: 0 }, speak: { ok: 0, n: 0 }, last: 0 });
}

export function record(p: Progress, id: string, kind: "listen" | "speak", word: string, ok: boolean, now = Date.now()): Progress {
  const r = rec(p, id);
  r[kind].n++;
  if (ok) r[kind].ok++;
  else p.misses[word] = (p.misses[word] ?? 0) + 1;
  r.last = now;
  return p;
}

export function rate(t: Tally | undefined): number | null {
  return t && t.n ? t.ok / t.n : null;
}

/** 次に練習すべき項目: 未着手 → 正答率が低い順 */
export function recommend(p: Progress, ids: string[]): string | undefined {
  const untried = ids.find(id => !p.contrasts[id]);
  if (untried) return untried;
  let best: string | undefined, worst = Infinity;
  for (const id of ids) {
    const r = p.contrasts[id];
    const score = Math.min(rate(r.listen) ?? 0, rate(r.speak) ?? 0);
    if (score < worst) { worst = score; best = id; }
  }
  return best;
}

export function weakWords(p: Progress, words: string[], limit = 4): string[] {
  return words.filter(w => (p.misses[w] ?? 0) > 0)
    .sort((a, b) => (p.misses[b] ?? 0) - (p.misses[a] ?? 0)).slice(0, limit);
}

export function load(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Progress;
      if (p && p.v === 1) return p;
    }
  } catch { /* 読めなければ新規 */ }
  return empty();
}

export function save(p: Progress): void {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* 保存できない環境では無視 */ }
}

export function reset(): Progress {
  try { localStorage.removeItem(KEY); } catch { /* noop */ }
  return empty();
}
