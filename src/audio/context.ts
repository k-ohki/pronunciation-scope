import { state } from "../state";

export function ensureCtx(): AudioContext {
  if (!state.ctx) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    state.ctx = new C();
  }
  if (state.ctx.state === "suspended") void state.ctx.resume();
  return state.ctx;
}
