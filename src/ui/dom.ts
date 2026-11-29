export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document): T => {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`missing ${sel}`);
  return el;
};

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

export function pct(r: number | null): string {
  return r === null ? "–" : `${Math.round(r * 100)}%`;
}

type KeyHandler = (e: KeyboardEvent) => void;
let keyHandler: KeyHandler | null = null;

/** 画面ごとのキーボード操作。画面が変わると置き換わる */
export function onKeys(h: KeyHandler | null): void { keyHandler = h; }

document.addEventListener("keydown", e => {
  if (!keyHandler || e.metaKey || e.ctrlKey || e.altKey) return;
  const t = e.target as HTMLElement | null;
  if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
  keyHandler(e);
});
