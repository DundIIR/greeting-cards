import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import "./engine/chrome.css";
import { installBrowserPolicy } from "./ui/browser-policy";
const disposeBrowserPolicy = installBrowserPolicy();
if (import.meta.hot) import.meta.hot.dispose(disposeBrowserPolicy);
const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
