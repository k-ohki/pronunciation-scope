/**
 * 練習項目ごとのお手本の音声を IndexedDB に保存する (端末の外には出ない)。
 * 次に開いたときも同じお手本で練習を続けられるようにするため。
 */
export interface StoredModel { sr: number; x: Float32Array; label: string }

const DB = "pscope", STORE = "models";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) { reject(new Error("no indexedDB")); return; }
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const r = fn(db.transaction(STORE, mode).objectStore(STORE));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export async function saveModel(item: string, m: StoredModel): Promise<void> {
  try { await tx("readwrite", s => s.put({ sr: m.sr, x: m.x.slice(), label: m.label }, item)); } catch { /* 保存できなくても練習は続けられる */ }
}

export async function loadModel(item: string): Promise<StoredModel | null> {
  try { return (await tx<StoredModel | undefined>("readonly", s => s.get(item))) ?? null; } catch { return null; }
}

export async function deleteModel(item: string): Promise<void> {
  try { await tx("readwrite", s => s.delete(item)); } catch { /* noop */ }
}
