import "../styles.css";
import { createRoot } from "react-dom/client";
import DiceApp from "./DiceApp";
import { cleanDiceEntry, diceOrigin, tavernArrival } from "./origin";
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
const returnToGreeting = origin.returnPath && !standaloneMode.matches &&
  !(navigator as Navigator & { standalone?: boolean }).standalone &&
  tavernArrival(location.search, import.meta.env.BASE_URL, import.meta.env.DEV, location.href, document.referrer,
    (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type ?? "navigate")
  ? () => location.replace(origin.returnPath!)
  : undefined;
// Pending gift is per tab, not a persistent return permission. A reload before
// claiming may finish the gift, but must never restore the back button.
const pendingKey = "tavern-dice:pending-gift:v1" + (origin.preview ? ":preview" : "");
let fromGreeting = origin.fromGreeting;
try {
  if (origin.fromGreeting) sessionStorage.setItem(pendingKey, "1");
  fromGreeting ||= sessionStorage.getItem(pendingKey) === "1";
} catch { /* storage blocked: continue in memory */ }
const clean = cleanDiceEntry(location.href, import.meta.env.DEV);
if (clean.href !== location.href) history.replaceState(history.state, "", clean);
const received = () => { try { sessionStorage.removeItem(pendingKey); } catch { /* no persisted pending state */ } };
const root = document.getElementById("root");
if (root) createRoot(root).render(<DiceApp fromGreeting={fromGreeting} onReturn={returnToGreeting} onReceived={received} />);