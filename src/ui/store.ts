import { load, record, save, type Progress } from "../core/progress";

export let progress: Progress = load();

export function track(id: string, kind: "listen" | "speak", word: string, ok: boolean): void {
  record(progress, id, kind, word, ok);
  save(progress);
}

export function replace(p: Progress): void { progress = p; }
