import { HOP_SEC, IMG_H } from "../dsp/constants";
import type { Take } from "../dsp/take";
import { playheadSec } from "../state";
import { COL, UI_FONT, fit } from "./canvas";
import { spectrogramImage } from "./heatmap";

/** 「あなた」「お手本」の小さなスペクトログラム */
export function drawMini(cv: HTMLCanvasElement, t: Take | null, emptyText: string): void {
  const { g, w, h } = fit(cv); g.fillStyle = "#05060a"; g.fillRect(0, 0, w, h);
  if (!t || !t.frames.length) { g.fillStyle = COL.muted; g.font = `12px ${UI_FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(emptyText, w / 2, h / 2); return; }
  const img = spectrogramImage(t), n = t.frames.length, span = Math.max(n * HOP_SEC, 1), pw = w * (n * HOP_SEC) / span;
  g.drawImage(img, 0, 0, n, IMG_H, 0, 0, pw, h);
  const s = playheadSec(t); if (s !== null) { g.fillStyle = "#fff"; g.fillRect(s / span * w - 0.75, 0, 1.5, h); }
}
