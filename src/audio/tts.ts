import { ITEMS } from "../content/items";
import { setStatus } from "../events";
import { state } from "../state";
import { startRec, stopRec } from "./recorder";

export const hasTTS = "speechSynthesis" in window;

export function speak(onend?: () => void): void {
  const u = new SpeechSynthesisUtterance(ITEMS[state.item].say); u.lang = "en-US"; u.rate = 0.8;
  const v = speechSynthesis.getVoices().find(v => /en[-_]US/i.test(v.lang)); if (v) u.voice = v;
  if (onend) { u.onend = onend; u.onerror = onend; }
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}

/** 合成音声をスピーカー → マイク経由で録り、お手本にする */
export function captureTTS(): void {
  if (state.live) return;
  state.ttsCapture = true;
  void startRec("model", () => {
    setStatus("合成音声を再生しながら録音中…（スピーカー音量を上げてください）");
    let done = false;
    const end = () => { if (done) return; done = true; setTimeout(() => { if (state.liveSlot === "model") stopRec(); }, 400); };
    setTimeout(() => speak(end), 250); setTimeout(end, 7000);
  });
}
