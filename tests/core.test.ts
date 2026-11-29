import { describe, expect, it } from "vitest";
import { CONTRASTS, HOMOPHONES } from "../src/content/contrasts";
import { alignSentence, judgeWord, tokenize } from "../src/core/judge";
import { buildQuiz } from "../src/core/quiz";
import { empty, rate, recommend, record, weakWords } from "../src/core/progress";

const seeded = (s = 1) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

describe("content", () => {
  it("各対に2語以上の組と文がある", () => {
    for (const c of CONTRASTS) {
      expect(c.pairs.length).toBeGreaterThanOrEqual(4);
      expect(c.sentences.length).toBeGreaterThanOrEqual(2);
      for (const [a, b] of c.pairs) expect(a).not.toBe(b);
    }
  });
  it("同音異義語が最小対の相手と重ならない", () => {
    for (const c of CONTRASTS) for (const [a, b] of c.pairs) {
      expect(HOMOPHONES[a.toLowerCase()] ?? []).not.toContain(b.toLowerCase());
      expect(HOMOPHONES[b.toLowerCase()] ?? []).not.toContain(a.toLowerCase());
    }
  });
});

describe("judgeWord", () => {
  it("狙った語なら correct", () => {
    expect(judgeWord(["right"], "right", "light").verdict).toBe("correct");
  });
  it("同音異義語も correct", () => {
    expect(judgeWord(["Write."], "right", "light").verdict).toBe("correct");
  });
  it("相手の語なら confused", () => {
    const j = judgeWord(["light", "right"], "right", "light");
    expect(j.verdict).toBe("confused");
    expect(j.heard).toBe("light");
  });
  it("第1候補が無関係なら次の候補で決める", () => {
    expect(judgeWord(["bright", "right"], "right", "light").verdict).toBe("correct");
  });
  it("どちらでもなければ unclear", () => {
    expect(judgeWord(["night"], "right", "light").verdict).toBe("unclear");
  });
  it("大文字や記号を無視", () => {
    expect(tokenize("Luke's LOOK!")).toEqual(["luke's", "look"]);
    expect(judgeWord(["Luke"], "Luke", "look").verdict).toBe("correct");
  });
});

describe("alignSentence", () => {
  it("一致した語と欠けた語を区別する", () => {
    const r = alignSentence("Turn right at the light.", "turn right at the night");
    expect(r.words.map(w => w.ok)).toEqual([true, true, true, true, false]);
    expect(r.score).toBeCloseTo(0.8);
  });
  it("置き換わった語は伝わっていない扱い", () => {
    const r = alignSentence("I think three is enough.", "I sink tree is enough");
    expect(r.words.filter(w => !w.ok).map(w => w.word)).toEqual(["think", "three"]);
  });
});

describe("buildQuiz", () => {
  const c = CONTRASTS[0];
  it("指定数を作り、A/B が半々", () => {
    const q = buildQuiz(c, 10, seeded(3));
    expect(q).toHaveLength(10);
    expect(q.filter(x => x.answer === 0)).toHaveLength(5);
  });
  it("語が一巡するまで重複しない", () => {
    const q = buildQuiz(c, c.pairs.length, seeded(7));
    expect(new Set(q.map(x => x.pair[0])).size).toBe(c.pairs.length);
  });
  it("苦手な語を混ぜる", () => {
    const q = buildQuiz(c, 10, seeded(5), ["crime"]);
    expect(q.some(x => x.pair.includes("crime"))).toBe(true);
  });
});

describe("progress", () => {
  it("記録して正答率とおすすめを返す", () => {
    const p = empty();
    record(p, "r-l", "listen", "right", true);
    record(p, "r-l", "listen", "light", false);
    expect(rate(p.contrasts["r-l"].listen)).toBe(0.5);
    expect(weakWords(p, ["right", "light"])).toEqual(["light"]);
    expect(recommend(p, ["r-l", "th-s"])).toBe("th-s");
    record(p, "th-s", "listen", "think", true);
    record(p, "th-s", "speak", "think", true);
    record(p, "r-l", "speak", "right", true);
    expect(recommend(p, ["r-l", "th-s"])).toBe("r-l");
  });
});
