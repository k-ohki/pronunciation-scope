import "./styles/main.css";
import { findContrast } from "./content/contrasts";
import { renderHome } from "./ui/home";
import { renderLesson, type Tab } from "./ui/lesson";

const root = document.getElementById("app")!;
const TABS: Tab[] = ["tips", "listen", "speak", "sentences"];

function route(): void {
  speechSynthesis?.cancel();
  const m = location.hash.match(/^#\/c\/([\w-]+)(?:\/(\w+))?/);
  const c = m ? findContrast(m[1]) : undefined;
  if (c) {
    const tab = (TABS as string[]).includes(m![2] ?? "") ? (m![2] as Tab) : "tips";
    renderLesson(root, c, tab);
  } else {
    renderHome(root);
  }
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", route);
route();
