import { ITEMS } from "../content/items";
import { setStatus } from "../events";
import { state } from "../state";
import { startRec, stopRec } from "./recorder";

export const hasTTS = "speechSynthesis" in window;

/**
 * 端末内で動く英語の声だけを使う。Chrome の "Google ..." の声などオンラインの声
 * (localService = false) は、読み上げる文がサーバーへ送られるので使わない。
 */
export function localVoice(): SpeechSynthesisVoice | undefined {
  if (!hasTTS) return undefined;
  const vs = speechSynthesis.getVoices().filter(v => v.localService && /^en[-_]/i.test(v.lang));
  return vs.find(v => /en[-_]US/i.test(v.lang)) ?? vs[0];
}

if (hasTTS) speechSynthesis.addEventListener?.("voiceschanged", () => { /* 声の一覧の読み込みを促す */ });

export function speak(onend?: () => void): boolean {
  const v = localVoice();
  if (!v) { setStatus("この端末には使える英語の声がありません（オンラインの声は使いません）。OS の設定で英語の音声を追加してください。", true); return false; }
  const u = new SpeechSynthesisUtterance(ITEMS[state.item].say); u.voice = v; u.lang = v.lang; u.rate = 0.8;
  if (onend) { u.onend = onend; u.onerror = onend; }
  speechSynthesis.cancel(); speechSynthesis.speak(u);
  return true;
}

/** 合成音声をスピーカー → マイク経由で録り、お手本にする */
export function captureTTS(): void {
  if (state.live) return;
  if (!localVoice()) { speak(); return; }
  state.ttsCapture = true;
  void startRec("model", () => {
    setStatus("合成音声を再生しながら録音中…（スピーカーから音を出してください。イヤホンでは録れません）");
    let done = false;
    const end = () => { if (done) return; done = true; setTimeout(() => { if (state.liveSlot === "model") stopRec(); }, 400); };
    setTimeout(() => speak(end), 250); setTimeout(end, 7000);
  });
}
