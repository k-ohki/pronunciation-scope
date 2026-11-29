import type { Contrast } from "../content/contrasts";

export interface Question {
  pair: [string, string];
  /** 正解の側 (0 = 音A, 1 = 音B) */
  answer: 0 | 1;
}

export type Rng = () => number;

export function shuffle<T>(xs: T[], rng: Rng = Math.random): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * 出題列を作る。語を一巡するまで重複させず、A/B がほぼ半々になるようにする。
 * 苦手な語 (weak) は1回ずつ追加で混ぜる。
 */
export function buildQuiz(c: Contrast, n: number, rng: Rng = Math.random, weak: string[] = []): Question[] {
  const out: Question[] = [];
  const sides = shuffle(Array.from({ length: n }, (_, i) => (i % 2) as 0 | 1), rng);
  const weakPairs = c.pairs.filter(p => p.some(w => weak.includes(w)));
  let pool: [string, string][] = [];
  let w = 0;
  for (let i = 0; i < n; i++) {
    if (i % 3 === 2 && w < weakPairs.length) { out.push({ pair: weakPairs[w++], answer: sides[i] }); continue; }
    if (!pool.length) pool = shuffle(c.pairs, rng);
    out.push({ pair: pool.pop()!, answer: sides[i] });
  }
  return out;
}
