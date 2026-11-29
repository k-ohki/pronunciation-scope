/** 合成音声。聞き分けでは毎回ちがう英語の声・速さで読ませ、話者の多様性を出す */
export const hasTTS = typeof window !== "undefined" && "speechSynthesis" in window;

let voices: SpeechSynthesisVoice[] = [];
function refresh() {
  voices = speechSynthesis.getVoices().filter(v => /^en[-_]/i.test(v.lang));
}
if (hasTTS) {
  refresh();
  speechSynthesis.addEventListener?.("voiceschanged", refresh);
}

export function voiceCount(): number { return voices.length; }

function preferred(): SpeechSynthesisVoice | undefined {
  return voices.find(v => /en[-_]US/i.test(v.lang) && v.localService) ?? voices.find(v => /en[-_]US/i.test(v.lang)) ?? voices[0];
}

export interface SpeakOptions {
  /** true: 毎回ランダムな声と速さ */
  vary?: boolean;
  rate?: number;
}

let lastVoice: SpeechSynthesisVoice | undefined;

export function speak(text: string, opts: SpeakOptions = {}): Promise<void> {
  if (!hasTTS) return Promise.resolve();
  return new Promise(resolve => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    let v = preferred();
    if (opts.vary && voices.length > 1) {
      const others = voices.filter(x => x !== lastVoice);
      v = others[Math.floor(Math.random() * others.length)];
    }
    if (v) { u.voice = v; u.lang = v.lang; }
    lastVoice = v;
    u.rate = opts.rate ?? (opts.vary ? 0.8 + Math.random() * 0.2 : 0.9);
    let done = false;
    const end = () => { if (!done) { done = true; resolve(); } };
    u.onend = end; u.onerror = end;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
    setTimeout(end, 8000);
  });
}

/** 直前と同じ声で読む（「もう一度聞く」用） */
export function speakSame(text: string, rate = 0.85): Promise<void> {
  if (!hasTTS) return Promise.resolve();
  return new Promise(resolve => {
    const u = new SpeechSynthesisUtterance(text);
    if (lastVoice) { u.voice = lastVoice; u.lang = lastVoice.lang; } else u.lang = "en-US";
    u.rate = rate;
    u.onend = () => resolve(); u.onerror = () => resolve();
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
    setTimeout(resolve, 8000);
  });
}

export const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
