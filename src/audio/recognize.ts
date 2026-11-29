/** ブラウザ内蔵の音声認識 (Web Speech API)。Chrome / Edge / Safari で動作 */
interface RecAlt { transcript: string }
interface RecResultList { length: number; [i: number]: { length: number; [j: number]: RecAlt } }
interface Rec {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: { results: RecResultList }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type RecCtor = new () => Rec;

const Ctor: RecCtor | undefined = typeof window !== "undefined"
  ? ((window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor }).SpeechRecognition
    ?? (window as unknown as { webkitSpeechRecognition?: RecCtor }).webkitSpeechRecognition)
  : undefined;

export const hasRecognition = !!Ctor;

export class RecognitionError extends Error {
  constructor(public code: string) { super(code); }
}

let current: Rec | null = null;

/** 1回分の発話を聞き取り、候補を確からしい順に返す */
export function listenOnce(timeoutMs = 7000): Promise<string[]> {
  if (!Ctor) return Promise.reject(new RecognitionError("unsupported"));
  return new Promise((resolve, reject) => {
    const r = new Ctor();
    current = r;
    r.lang = "en-US";
    r.continuous = false;
    r.interimResults = false;
    r.maxAlternatives = 5;
    let alts: string[] = [];
    let failed: string | null = null;
    r.onresult = e => {
      const res = e.results[e.results.length - 1];
      alts = [];
      for (let i = 0; i < res.length; i++) alts.push(res[i].transcript);
    };
    r.onerror = e => { failed = e.error; };
    r.onend = () => {
      clearTimeout(t);
      current = null;
      if (alts.length) resolve(alts);
      else reject(new RecognitionError(failed ?? "no-speech"));
    };
    const t = setTimeout(() => r.stop(), timeoutMs);
    try { r.start(); } catch { reject(new RecognitionError("busy")); }
  });
}

export function stopListening(): void { current?.stop(); }

export function errorMessage(code: string): string {
  switch (code) {
    case "no-speech": return "声が聞き取れませんでした。マイクに近づいて、もう一度どうぞ。";
    case "not-allowed": case "service-not-allowed": return "マイクの使用が許可されていません。ブラウザのアドレスバーからマイクを許可してください。";
    case "audio-capture": return "マイクが見つかりません。接続を確認してください。";
    case "network": return "音声認識サービスに接続できませんでした。ネット接続を確認してください。";
    case "unsupported": return "このブラウザは音声認識に対応していません。";
    default: return `音声認識でエラーが起きました（${code}）。もう一度どうぞ。`;
  }
}
