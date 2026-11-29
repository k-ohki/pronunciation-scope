import { HOMOPHONES } from "../content/contrasts";

export function tokenize(s: string): string[] {
  return s.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter(Boolean);
}

/** 語とその同音異義語の集合（相手の語と同じになるものは除外） */
function forms(word: string, exclude: string): Set<string> {
  const w = word.toLowerCase();
  const ex = exclude.toLowerCase();
  const set = new Set([w, ...(HOMOPHONES[w] ?? [])]);
  set.delete(ex);
  for (const h of HOMOPHONES[ex] ?? []) if (h !== w) set.delete(h);
  return set;
}

export type WordVerdict = "correct" | "confused" | "unclear";

export interface WordJudgement {
  verdict: WordVerdict;
  /** 認識結果の第1候補 */
  heard: string;
}

/**
 * 音声認識の候補（確からしい順）から、狙った語として伝わったかを判定する。
 * 候補を上から見て、最初に target か other のどちらかを含むもので決める。
 */
export function judgeWord(alternatives: string[], target: string, other: string): WordJudgement {
  const heard = alternatives[0]?.trim() ?? "";
  const t = forms(target, other);
  const o = forms(other, target);
  for (const alt of alternatives) {
    const toks = tokenize(alt);
    if (toks.some(x => t.has(x))) return { verdict: "correct", heard };
    if (toks.some(x => o.has(x))) return { verdict: "confused", heard };
  }
  return { verdict: "unclear", heard };
}

export interface AlignedWord {
  word: string;
  ok: boolean;
}

/** 手本の文と認識結果を最長共通部分列で対応づけ、手本の各語が伝わったかを返す */
export function alignSentence(reference: string, heard: string): { words: AlignedWord[]; score: number } {
  const ref = reference.split(/\s+/).filter(Boolean);
  const refT = ref.map(w => tokenize(w)[0] ?? "");
  const hyp = tokenize(heard);
  const n = refT.length, m = hyp.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const same = (a: string, b: string) => a === b || (HOMOPHONES[a]?.includes(b) ?? false) || (HOMOPHONES[b]?.includes(a) ?? false);
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = same(refT[i], hyp[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ok = new Array<boolean>(n).fill(false);
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (same(refT[i], hyp[j])) { ok[i] = true; i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  const words = ref.map((word, k) => ({ word, ok: ok[k] }));
  const score = n ? ok.filter(Boolean).length / n : 0;
  return { words, score };
}
