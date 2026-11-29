/**
 * ElevenLabs でお手本の音声を作る (使うのは API キーを設定したときだけ)。
 * 送るのは読み上げる文と API キーだけで、録音したあなたの声は送らない。
 * 生成した音声は端末内 (IndexedDB) にキャッシュし、同じ文・声・モデルでは API を呼ばない。
 */
import { loadTTS, saveTTS } from "../store/models";

export const SAMPLE_RATE = 24000;
export const DEFAULT_VOICE = { id: "21m00Tcm4TlvDq8ikWAM", name: "Rachel" };
export const MODELS = [
  { id: "eleven_multilingual_v2", label: "Multilingual v2（高品質）" },
  { id: "eleven_flash_v2_5", label: "Flash v2.5（速い・安い）" },
] as const;
const BASE = "https://api.elevenlabs.io";

export interface Settings { apiKey: string; voiceId: string; voiceName: string; modelId: string }

const KEY = "pscope:elevenlabs";
export function loadSettings(): Settings {
  const d: Settings = { apiKey: "", voiceId: DEFAULT_VOICE.id, voiceName: DEFAULT_VOICE.name, modelId: MODELS[0].id };
  try { return { ...d, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>) }; } catch { return d; }
}
export function saveSettings(s: Settings): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 保存できなければこのタブの間だけ有効 */ }
}

export class ElevenLabsError extends Error {}

/** FNV-1a 64bit (mac 版の TTSCache と同じキー) */
export function cacheKey(text: string, voiceId: string, modelId: string): string {
  let h = 0xcbf29ce484222325n;
  for (const b of new TextEncoder().encode(`${voiceId}|${modelId}|${text}`)) h = BigInt.asUintN(64, (h ^ BigInt(b)) * 0x100000001b3n);
  return h.toString(16).padStart(16, "0");
}

/** 16bit リトルエンディアン PCM → Float32 (-1..1) */
export function decodePCM16(buf: ArrayBuffer): Float32Array {
  const v = new DataView(buf), n = buf.byteLength >> 1, out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = v.getInt16(2 * i, true) / 32768;
  return out;
}

function errorText(status: number, body: string): string {
  let msg = body.slice(0, 200);
  try { const j = JSON.parse(body); msg = j?.detail?.message ?? (typeof j?.detail === "string" ? j.detail : msg); } catch { /* そのまま */ }
  if (status === 401) return "ElevenLabs の API キーが正しくありません (401)。";
  if (status === 429) return "ElevenLabs の利用上限に達しました (429)。しばらく待つか、プランを確認してください。";
  return `ElevenLabs エラー (${status}): ${msg}`;
}

async function call(path: string, apiKey: string, init: RequestInit = {}): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(BASE + path, { ...init, headers: { "xi-api-key": apiKey, ...(init.headers ?? {}) } });
  } catch {
    throw new ElevenLabsError("ElevenLabs に接続できませんでした（ネット接続を確認してください）。");
  }
  if (!res.ok) throw new ElevenLabsError(errorText(res.status, await res.text().catch(() => "")));
  return res;
}

const pending = new Map<string, Promise<Float32Array>>();

/**
 * 文を音声にする。まず端末内のキャッシュを見て、無いときだけ API を呼ぶ。
 * 同じ文の生成が重なっても API は 1 回だけ。fromCache で課金の有無が分かる。
 */
export async function synthesize(text: string, s: Settings): Promise<{ x: Float32Array; fromCache: boolean }> {
  if (!s.apiKey) throw new ElevenLabsError("ElevenLabs の API キーが設定されていません。");
  const key = cacheKey(text, s.voiceId, s.modelId);
  const cached = await loadTTS(key);
  if (cached && cached.length) return { x: cached, fromCache: true };
  let p = pending.get(key);
  if (!p) {
    p = (async () => {
      const res = await call(`/v1/text-to-speech/${encodeURIComponent(s.voiceId)}?output_format=pcm_24000`, s.apiKey, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "audio/pcm" },
        body: JSON.stringify({ text, model_id: s.modelId }),
      });
      const x = decodePCM16(await res.arrayBuffer());
      if (!x.length) throw new ElevenLabsError("ElevenLabs から空の音声が返りました。");
      await saveTTS(key, x);
      return x;
    })().finally(() => pending.delete(key));
    pending.set(key, p);
  }
  return { x: await p, fromCache: false };
}

export interface Voice { voice_id: string; name: string; labels?: Record<string, string> }

/** 声の一覧 (音声の生成ではないのでクレジットは使わない) */
export async function listVoices(apiKey: string): Promise<Voice[]> {
  const res = await call("/v1/voices", apiKey);
  const j = (await res.json()) as { voices: Voice[] };
  return j.voices.sort((a, b) => a.name.localeCompare(b.name));
}
