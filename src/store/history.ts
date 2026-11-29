import type { Part } from "../score/score";

/** 1 回分の採点記録。端末のブラウザ (localStorage) にだけ保存する */
export interface Attempt {
  /** 時刻 (ms) */
  t: number;
  total: number;
  parts: Partial<Record<Part, number>>;
}

const KEY = "pscope:history:v1";
const CAP = 300;

type Store = Record<string, Attempt[]>;

function read(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const v = JSON.parse(raw) as Store; if (v && typeof v === "object") return v; }
  } catch { /* 読めなければ空 */ }
  return {};
}

let store: Store = read();

export function history(item: string): Attempt[] {
  return store[item] ?? [];
}

export function addAttempt(item: string, a: Attempt): void {
  const list = (store[item] ??= []);
  list.push(a);
  if (list.length > CAP) list.splice(0, list.length - CAP);
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* 保存できない環境では今回分だけ保持 */ }
}

export function clearHistory(item: string): void {
  delete store[item];
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* noop */ }
}

export function best(list: Attempt[]): number | null {
  return list.length ? Math.max(...list.map(a => a.total)) : null;
}

/** テスト用 */
export function _reset(): void { store = {}; }
