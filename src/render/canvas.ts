export const MONO = '11px "JetBrains Mono", ui-monospace, monospace';
export const UI_FONT = '"Zen Kaku Gothic New", system-ui, sans-serif';

/** canvas を表示サイズ × DPR に合わせ、CSS ピクセル座標で描ける 2D コンテキストを返す */
export function fit(cv: HTMLCanvasElement) {
  const r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const g = cv.getContext("2d")!; g.setTransform(d, 0, 0, d, 0, 0);
  return { g, w: r.width, h: r.height };
}

export interface Colors { you: string; model: string; f1: string; f2: string; f3: string; muted: string; line: string; panel: string; fg: string }
export let COL = {} as Colors;

const css = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

/** CSS 変数から描画色を読み込む */
export function readColors(): void {
  COL = { you: css("--you"), model: css("--model"), f1: css("--f1"), f2: css("--f2"), f3: css("--f3"), muted: css("--muted"), line: css("--line"), panel: css("--panel"), fg: css("--fg") };
}
