import { state } from "../state";
import { drawSpec } from "./spectrogram";
import { drawPitch } from "./pitch";
import { drawMini } from "./mini";
import { drawVowel } from "./vowel";

const el = <T extends HTMLCanvasElement>(id: string) => document.getElementById(id) as T;

function drawAll(): void {
  drawSpec(el("spec")); drawPitch(el("pitch"));
  drawMini(el("miniYou"), state.liveSlot === "you" ? state.live : state.you, "未録音");
  drawMini(el("miniModel"), state.liveSlot === "model" ? state.live : state.model, "お手本なし");
  drawVowel(el("vowel"));
}

/** 録音中は解析を進め、dirty のときだけ再描画する */
export function startRenderLoop(): void {
  const loop = () => {
    if (state.live) { state.live.process(false, 8); state.dirty = true; }
    if (state.play) state.dirty = true;
    if (state.dirty) { state.dirty = false; drawAll(); }
    requestAnimationFrame(loop);
  };
  new ResizeObserver(() => { state.dirty = true; }).observe(document.body);
  if (document.fonts) void document.fonts.ready.then(() => { state.dirty = true; });
  requestAnimationFrame(loop);
}
