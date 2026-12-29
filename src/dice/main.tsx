import "../styles.css";
import { createRoot } from "react-dom/client";
import DiceApp from "./DiceApp";
import { diceOrigin } from "./origin";
import { installBrowserPolicy } from "../ui/browser-policy";
const dispose = installBrowserPolicy();
// iOS home-screen web apps can report dynamic viewport units shorter than
// the actual standalone window. Let the fixed window edges define its frame.
const standaloneMode = window.matchMedia("(display-mode: standalone)");
const syncStandalone = () => document.documentElement.classList.toggle(
  "dice-standalone", standaloneMode.matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone),
);
syncStandalone();
standaloneMode.addEventListener("change", syncStandalone);
if (import.meta.hot) import.meta.hot.dispose(() => {
  standaloneMode.removeEventListener("change", syncStandalone);
  document.documentElement.classList.remove("dice-standalone");
  dispose();
});

const origin = diceOrigin(location.search, import.meta.env.BASE_URL, import.meta.env.DEV);
const returnToGreeting = origin.returnPath && !origin.separate
  ? () => location.assign(origin.returnPath!)
  : undefined;
const root = document.getElementById("root");
if (root) createRoot(root).render(<DiceApp fromGreeting={origin.fromGreeting} onReturn={returnToGreeting} />);