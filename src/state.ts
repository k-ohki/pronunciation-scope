import type { Take } from "./dsp/take";
import type { VoiceType } from "./content/vowels";
import type { OnlineAligner } from "./score/align";
import type { ScoreResult } from "./score/score";
import type { ModelSource } from "./store/models";

export type Slot = "you" | "model";

export interface PlayState {
  take: Take;
  src: AudioBufferSourceNode;
  ctx: AudioContext;
  start: number;
}

export interface AppState {
  item: number;
  mode: "wide" | "narrow";
  axis: "lin" | "log";
  voice: VoiceType;
  showF: boolean;
  you: Take | null;
  model: Take | null;
  /** スコープに表示している側 */
  sel: Slot;
  /** 録音中の Take と録音先 */
  live: Take | null;
  liveSlot: Slot | null;
  ctx: AudioContext | null;
  stream: MediaStream | null;
  node: AudioNode | null;
  src: MediaStreamAudioSourceNode | null;
  play: PlayState | null;
  ttsCapture: boolean;
  modelLabel: string;
  /** お手本が ElevenLabs 製なら、その声とモデル */
  modelSource: ModelSource | null;
  /** ElevenLabs でお手本を生成中 */
  generating: boolean;
  /** 録音中のお手本への追従 (あなたの録音のみ) */
  aligner: OnlineAligner | null;
  /** 直近の採点結果 (you と model の比較) */
  result: ScoreResult | null;
  /** 再描画が必要か */
  dirty: boolean;
}

export const state: AppState = {
  item: 0, mode: "wide", axis: "lin", voice: "f", showF: true,
  you: null, model: null, sel: "model",
  live: null, liveSlot: null, ctx: null, stream: null, node: null, src: null,
  play: null, ttsCapture: false, modelLabel: "", modelSource: null, generating: false, aligner: null, result: null, dirty: true,
};

export const invalidate = (): void => { state.dirty = true; };

/** 画面に出す Take (録音中ならライブ側) */
export function currentTake(): Take | null {
  if (state.live && state.liveSlot === state.sel) return state.live;
  return state.sel === "you" ? state.you : state.model;
}

/** 再生ヘッドの位置 (秒)。この Take を再生中でなければ null */
export function playheadSec(take: Take | null): number | null {
  const p = state.play;
  return p && p.take === take ? p.ctx.currentTime - p.start : null;
}
