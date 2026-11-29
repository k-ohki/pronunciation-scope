import type { Take } from "../dsp/take";
import { state, invalidate } from "../state";
import { ensureCtx } from "./context";

export function stopPlay(): void {
  if (state.play) { try { state.play.src.stop(); } catch { /* 既に停止済み */ } state.play = null; }
}

export function play(t: Take | null, onEnded?: () => void): void {
  if (!t) return;
  const ctx = ensureCtx(); stopPlay();
  const buf = ctx.createBuffer(1, t.len, t.sr); buf.copyToChannel(t.x.slice(0, t.len), 0);
  const s = ctx.createBufferSource(); s.buffer = buf; s.connect(ctx.destination); s.start();
  state.play = { take: t, src: s, ctx, start: ctx.currentTime };
  s.onended = () => {
    if (state.play && state.play.src === s) { state.play = null; invalidate(); onEnded?.(); }
  };
}
