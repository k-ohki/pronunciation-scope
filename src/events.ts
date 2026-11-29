/** レイヤー間 (audio → ui) を疎結合にするための最小のイベントバス */
export interface AppEvents {
  status: { text: string; error: boolean };
  /** 録音の開始・停止 */
  recording: void;
  /** あなた / お手本の Take が入れ替わった・選択が変わった */
  takes: void;
  /** 採点結果が出た (null = 消えた) */
  score: void;
}

type Handler<T> = (payload: T) => void;
const handlers: { [K in keyof AppEvents]?: Handler<AppEvents[K]>[] } = {};

export function on<K extends keyof AppEvents>(name: K, fn: Handler<AppEvents[K]>): void {
  (handlers[name] ??= [] as never).push(fn as never);
}

export function emit<K extends keyof AppEvents>(name: K, ...args: AppEvents[K] extends void ? [] : [AppEvents[K]]): void {
  (handlers[name] as Handler<AppEvents[K]>[] | undefined)?.forEach(fn => fn(args[0] as AppEvents[K]));
}

export const setStatus = (text: string, error = false): void => emit("status", { text, error });
