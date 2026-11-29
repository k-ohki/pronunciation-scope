// フォントも同梱し、外部サーバーへは一切アクセスしない
import "@fontsource/zen-kaku-gothic-new/400.css";
import "@fontsource/zen-kaku-gothic-new/700.css";
import "@fontsource/gentium-book-plus/400.css";
import "@fontsource/gentium-book-plus/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "./styles/main.css";
import { readColors } from "./render/canvas";
import { startRenderLoop } from "./render";
import { initOptions } from "./ui/options";
import { initPractice } from "./ui/practice";
import { initRecording } from "./ui/recording";
import { initScore } from "./ui/score";
import { initStatus } from "./ui/status";
import { initTakes } from "./ui/takes";

readColors();
initStatus();
initOptions();
initRecording();
initTakes();
initScore();
initPractice();
startRenderLoop();
