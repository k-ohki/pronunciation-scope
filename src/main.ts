import "./styles/main.css";
import { synthDemo } from "./dsp/synth";
import { emit, setStatus } from "./events";
import { readColors } from "./render/canvas";
import { startRenderLoop } from "./render";
import { state } from "./state";
import { initOptions } from "./ui/options";
import { initPractice } from "./ui/practice";
import { initRecording } from "./ui/recording";
import { initStatus } from "./ui/status";
import { initTakes } from "./ui/takes";

readColors();
initStatus();
initPractice();
initOptions();
initRecording();
initTakes();

state.model = synthDemo();
emit("takes");
setStatus("例として合成音声（i→ɑ→u の母音変化）を表示中。録音ボタンで自分の声を記録できます。");
startRenderLoop();
