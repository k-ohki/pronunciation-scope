/**
 * 端末内 (IndexedDB) の保存領域。
 * - models: 練習項目ごとのお手本の音声 (次回も同じお手本で続けられるように)
 * - tts: ElevenLabs で生成した音声のキャッシュ (同じ文・声・モデルでは API を呼ばない)
 */
export interface ModelSource { kind: "elevenlabs"; voiceId: string; modelId: string }
export interface StoredModel { sr: number; x: Float32Array; label: string; source?: ModelSource }

const DB = "pscope", MODELS = "models", TTS = "tts";

let dbp: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  return dbp ??= new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) { reject(new Error("no indexedDB")); return; }
    const req = indexedDB.open(DB, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MODELS)) db.createObjectStore(MODELS);
      if (!db.objectStoreNames.contains(TTS)) db.createObjectStore(TTS);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { dbp = null; reject(req.error); };
  });
}

async function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const r = fn(db.transaction(store, mode).objectStore(store));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export async function saveModel(item: string, m: StoredModel): Promise<void> {
  try { await tx(MODELS, "readwrite", s => s.put({ ...m, x: m.x.slice() }, item)); } catch { /* 保存できなくても練習は続けられる */ }
}

export async function loadModel(item: string): Promise<StoredModel | null> {
  try { return (await tx<StoredModel | undefined>(MODELS, "readonly", s => s.get(item))) ?? null; } catch { return null; }
}

export async function deleteModel(item: string): Promise<void> {
  try { await tx(MODELS, "readwrite", s => s.delete(item)); } catch { /* noop */ }
}

export async function loadTTS(key: string): Promise<Float32Array | null> {
  try { return (await tx<Float32Array | undefined>(TTS, "readonly", s => s.get(key))) ?? null; } catch { return null; }
}

export async function saveTTS(key: string, x: Float32Array): Promise<void> {
  try { await tx(TTS, "readwrite", s => s.put(x, key)); } catch { /* 保存できなければ次回また生成する */ }
}
