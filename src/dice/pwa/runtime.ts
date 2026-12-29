import { isDicePreview } from "../origin";
/** Bound only by the independent dice entry, never by the story. */
export type OfflineState =
  "checking" | "ready" | "dev" | "insecure" | "unavailable";
export function diceURL(): URL {
  // Both /base/dice/ and /base/dice/index.html resolve to the clean share URL.
  return new URL("./", location.href);
}
type InstallEvent = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
let deferred: InstallEvent | null = null;
let browserInstalled = false;
const subscribers = new Set<() => void>();
function notify() {
  for (const listener of subscribers) listener();
}
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (raw) => {
    raw.preventDefault();
    deferred = raw as InstallEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    browserInstalled = true;
    deferred = null;
    notify();
  });
}
export function subscribeInstall(cb: () => void) {
  const view = window.matchMedia("(display-mode: standalone)");
  subscribers.add(cb);
  view.addEventListener("change", cb);
  return () => {
    subscribers.delete(cb);
    view.removeEventListener("change", cb);
  };
}
export function standalone() {
  return (
    browserInstalled ||
    !!(navigator as Navigator & { standalone?: boolean }).standalone ||
    window.matchMedia("(display-mode: standalone)").matches
  );
}
export function canPrompt() {
  return !!deferred;
}
export async function nativePrompt() {
  const event = deferred;
  if (!event) return false;
  deferred = null;
  notify();
  await event.prompt(); // Called from an actual user click, before any await.
  const choice = await event.userChoice;
  // Acceptance does not by itself prove installation; wait for appinstalled.
  return choice.outcome === "accepted";
}

function checked(worker: ServiceWorker): Promise<boolean> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const done = (answer: boolean) => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(answer);
    };
    const timer = window.setTimeout(() => done(false), 3500);
    channel.port1.onmessage = (event) => done(event.data === true);
    try {
      worker.postMessage("DICE_OFFLINE_CHECK", [channel.port2]);
    } catch {
      done(false);
    }
  });
}
function startOffline(report: (state: OfflineState) => void) {
  if (!window.isSecureContext) {
    report("insecure");
    return () => {};
  }
  if (!import.meta.env.PROD) {
    report("dev");
    return () => {};
  }
  if (!("serviceWorker" in navigator)) {
    report("unavailable");
    return () => {};
  }
  let alive = true;
  let generation = 0;
  let registration: ServiceWorkerRegistration | undefined;
  const abort = new AbortController();
  const options = { signal: abort.signal };
  const known = new WeakSet<ServiceWorker>();
  const ping = async () => {
    if (!alive || !registration) return;
    const token = ++generation;
    for (const w of [
      registration.active,
      registration.installing,
      registration.waiting,
    ]) {
      if (!w || known.has(w)) continue;
      known.add(w);
      w.addEventListener("statechange", ping, options);
    }
    const { active, installing, waiting } = registration;
    const next =
      active?.state === "activated"
        ? (await checked(active))
          ? "ready"
          : "unavailable"
        : (installing && installing.state !== "redundant") ||
            waiting ||
            (active && active.state !== "redundant")
          ? "checking"
          : "unavailable";
    if (alive && token === generation) report(next);
  };
  report("checking");
  const scope = diceURL();
  navigator.serviceWorker
    .register(new URL("sw.js", scope), {
      scope: scope.href,
      updateViaCache: "none",
    })
    .then((reg) => {
      if (!alive) return;
      registration = reg;
      window.addEventListener("dice:offline-check", ping, options);
      reg.addEventListener("updatefound", ping, options);
      navigator.serviceWorker.addEventListener(
        "controllerchange",
        ping,
        options,
      );
      document.addEventListener(
        "visibilitychange",
        () => {
          if (!document.hidden) void ping();
        },
        options,
      );
      // The exact scope matters even if a separate app has a worker at the same origin.
      if (reg.scope !== scope.href) {
        report("unavailable");
        return;
      }
      void ping();
    })
    .catch(() => {
      if (alive) report("unavailable");
    });
  return () => {
    alive = false;
    abort.abort();
  };
}

const nudged = new Set<string>();
function nudgeKey() {
  return (
    "tavern-dice:offered:v1:" +
    diceURL().pathname +
    (isDicePreview() ? ":preview" : "")
  );
}
export function sawOffer() {
  const key = nudgeKey();
  try {
    return nudged.has(key) || localStorage.getItem(key) === "1";
  } catch {
    return nudged.has(key);
  }
}
export function markOffer() {
  const key = nudgeKey();
  nudged.add(key);
  try {
    localStorage.setItem(key, "1");
  } catch {
    /* Private/quota: do not repeat this session. */
  }
}

// Start once at the independent dice entry, including its initial gift scene.
let offlineState: OfflineState = "checking";
const offlineSubscribers = new Set<(value: OfflineState) => void>();
if (typeof window !== "undefined") {
  const stop = startOffline((value) => {
    offlineState = value;
    for (const listener of offlineSubscribers) listener(value);
  });
  import.meta.hot?.dispose(stop);
}
export function watchOffline(listener: (state: OfflineState) => void) {
  offlineSubscribers.add(listener);
  listener(offlineState);
  return () => {
    offlineSubscribers.delete(listener);
  };
}
