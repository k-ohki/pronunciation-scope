// フォントも同梱する (外部と通信するのは ElevenLabs を設定したときだけ)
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
import { initElevenLabs } from "./ui/elevenlabs";
import { initTakes } from "./ui/takes";

readColors();
initStatus();
initOptions();
initRecording();
initTakes();
initScore();
initElevenLabs();
initPractice();
startRenderLoop();
