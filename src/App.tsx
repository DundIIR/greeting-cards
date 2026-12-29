import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { isCarryover, type Tap } from "./engine/gesture-fence";
import { StoryShell } from "./ui";
import { rendererFor } from "./engine/renderers";
import { setAudioEnabled, setAudioScene, playEffect } from "./audio";
import { cards } from "./engine/registry";
import type { CardConfig, Progress, SceneContentProps } from "./engine/types";
import { transition, type Action } from "./engine/progress";
import { createSession } from "./engine/session";
import { prepareDiceDeparture } from "./engine/dice-departure";
import { canReturnToBookmarks, returnToBookmarks, storyBack, storyView, openBookmark, visibleScene } from "./scenes/bookmarks";
import { previewAt } from "./engine/preview";
import { greeting } from "./scenes/copy";

const Workshop = import.meta.env.DEV
  ? lazy(() => import("./engine/DebugPanel"))
  : null;
const store = () => window.localStorage;
const labels = greeting.global;
function Station({ missing = false }: { missing?: boolean }) {
  useEffect(() => { document.title = missing ? "404 · " + labels.station.label : labels.station.label; }, [missing]);
  if (missing) return (
    <main className="gc-station gc-station--missing" style={{
      backgroundImage: `linear-gradient(180deg,#07141c12 0%,#101a1f36 27%,#101a1fed 63%,#101a1f 100%),url("${import.meta.env.BASE_URL}art/exterior.webp")`,
    }}>
      <div className="gc-missing-content">
        <div className="gc-missing-kicker"><span aria-hidden="true">❄</span> 404 <span aria-hidden="true">❄</span></div>
        <div className="gc-label">{labels.station.label}</div>
        <h1>{labels.station.missingTitle}</h1>
        <p>{labels.station.missingDescription}</p>
        <nav className="gc-card-directory" aria-label={labels.station.availableCards}>
          <h2>{labels.station.availableCards}</h2>
          {cards.map(card => <a key={card.id} href={import.meta.env.BASE_URL + "cards/" + card.slug + "/"}>
            <svg viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden="true"><rect x="3" y="7" width="26" height="18" rx="2"/><path d="m3 9 13 10L29 9M3 24l9-8m17 8-9-8"/><circle cx="16" cy="18" r="3" fill="#795048"/></svg>
            <span>{card.title}</span><span className="gc-card-arrow" aria-hidden="true">›</span>
          </a>)}
        </nav>
      </div>
    </main>
  );
  return (
    <main className="gc-station">
      <span aria-hidden="true" className="gc-seal">✧</span>
      <div className="gc-label">{labels.station.label}</div>
      <h1>{labels.station.title}</h1>
      <p>{labels.station.description}</p>
    </main>
  );
}
function DiceStorageDialog({ onClose, url }: { onClose: () => void; url: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    return () => { if (el?.open) el.close(); };
  }, []);
  return <dialog className="gc-dialog" ref={ref} aria-labelledby="gc-dice-warning" onCancel={(event) => { event.preventDefault();onClose(); }}>
    <h2 id="gc-dice-warning">{labels.diceStorageWarning.title}</h2>
    <p>{labels.diceStorageWarning.description}</p>
    <button className="gc-button" onClick={onClose}>{labels.diceStorageWarning.stayAction}</button>
    <button className="gc-button gc-quiet" onClick={() => { window.open(url,"_blank","noopener");onClose(); }}>{labels.diceStorageWarning.newTabAction}</button>
  </dialog>;
}
function CardStage({
  card,
  Content,
}: {
  card: CardConfig;
  Content: ComponentType<SceneContentProps>;
}) {
  const params = new URLSearchParams(location.search);
  const debug = import.meta.env.DEV && params.get("debug") === "1";
  const returningDice = params.get("resume") === "dice" && card.slug === "winter-tavern";
  const diceURL = `${import.meta.env.BASE_URL}dice/?from=winter-tavern${debug ? "&preview=1" : ""}`;
  const [session] = useState(() =>
    createSession(card, store, debug, (saved: Progress) => {
      if (import.meta.env.DEV && debug && params.get("scene"))
        return previewAt(card, params.get("scene")!, saved);
      if (!debug && saved.completed && !saved.archiveScene && saved.data.replaying !== true)
        return {
          ...saved,
          sceneId: card.scenes.at(-1)!.id,
          data: { ...saved.data, archiveReturn: false },
        };
      return saved;
    }),
  );
  const run = useSyncExternalStore(session.subscribe, session.snapshot);
  const p = storyView(run);
  const setP = session.apply;
  const [resume, setResume] = useState(
    () =>
      !run.archiveScene && (!debug || returningDice) &&
      (returningDice || !p.completed || p.data.replaying === true) &&
      p.furthestId !== card.scenes[0].id,
  );
  const [replay, setReplay] = useState(0),
    [diceWarning, setDiceWarning] = useState(false);
  const index = card.scenes.findIndex((s) => s.id === p.sceneId),
    scene = card.scenes[index];
  const armed = useRef(false);
  const firstFocus = useRef(true);
  const lastTap = useRef<Tap | null>(null);
  const soundAvailable =
    typeof window.AudioContext === "function" ||
    typeof (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext === "function";
  // Arm Web Audio in the original interaction, never in a timer or effect.
  // touchend helps iOS; click supports desktop and keyboard activation.
  const armSound = (event: Event) => {
    if (event.isTrusted && p.sound && soundAvailable && !armed.current &&
      !(event.target instanceof Element && event.target.closest(".shell-tool--sound, .gc-debug"))) {
      armed.current = setAudioEnabled(true, event);
    }
  };
  const guard = (e: ReactMouseEvent<HTMLDivElement>) => {
    const button =
      e.target instanceof Element ? e.target.closest("button") : null;
    armSound(e.nativeEvent);
    if (!button || e.detail === 0 || button.closest(".gc-debug")) return;
    const modal = document.querySelector<HTMLDialogElement>("dialog[open]");
    const at = performance.now(),
      tap = {
        at,
        x: e.clientX,
        y: e.clientY,
        view: [
          p.sceneId,
          p.flags.join(";"),
          resume,
          diceWarning,
          replay,
          modal ? modal.getAttribute("aria-labelledby") || modal.id || "dialog" : "",
        ].join("|"),
      };
    const last = lastTap.current;
    if (isCarryover(last, tap)) {
      if (last) lastTap.current = { ...last, at };
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    lastTap.current = tap;
  };
  const dispatch = useCallback(
    (a: Action) => setP((old) => old.archiveScene && a.type !== "sound" && a.type !== "reset" ? old : transition(card, old, a)),
    [card, setP],
  );
  useEffect(() => {
    const sync = () => session.sync();
    const onStorage = (evt: StorageEvent) => {
      if (evt.key === null || evt.key === session.key) sync();
    };
    const onVisible = () => {
      if (!document.hidden) sync();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", sync);
    window.addEventListener("pageshow", sync);
    document.addEventListener("visibilitychange", onVisible);
    sync();
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", sync);
      window.removeEventListener("pageshow", sync);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [session]);
  useEffect(() => {
    if (!p.sound) { armed.current = false; setAudioEnabled(false); }
  }, [p.sound]);
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    if (firstFocus.current) {
      firstFocus.current = false;
      return;
    }
    const el = document.querySelector<HTMLElement>(
      "[data-scene-heading],.scene-title,main h1,main h2",
    );
    if (el) {
      el.setAttribute("tabindex", "-1");
      el.focus({ preventScroll: true });
    }
  }, [p.sceneId, resume, replay]);
  useEffect(() => {
    document.title = card.title;
  }, [card.title]);
  useEffect(() => {
    setAudioScene(p.sceneId);
  }, [p.sceneId]);
  useEffect(
    () => () => {
      setAudioEnabled(false);
    },
    [],
  );
  const toggle = (e: ReactMouseEvent<HTMLButtonElement>) => {
    if (!soundAvailable) return;
    const value = !p.sound;
    armed.current = setAudioEnabled(value, e.nativeEvent);
    dispatch({ type: "sound", value });
  };
  const clearResumeMarker = (restarting = false) => {
    const url = new URL(location.href);
    url.searchParams.delete("resume");
    if (restarting && debug) url.searchParams.delete("scene");
    if (url.href !== location.href) history.replaceState(history.state, "", url);
  };
  const restart = () => {
    clearResumeMarker(true);
    setResume(false);
    setP((old) => transition(card, old, { type: "reset" }));
    setReplay((k) => k + 1);
  };
  const showBookmarks = () => {
    setResume(false);
    clearResumeMarker();
    setP((old) => returnToBookmarks(card, old, visibleScene(old)));
  };
  const bookmarkAction = canReturnToBookmarks(card, run) ? showBookmarks : undefined;
  const back = () => {
    setP((old) => storyBack(card, old, scene.id));
  };
  const openDice = () => {
    const result = session.checkpoint((old) => prepareDiceDeparture(card, old, scene.id));
    if (result === "saved") window.open(diceURL, "_blank", "noopener");
    else if (result === "unavailable") setDiceWarning(true);
  };
  const effect = useCallback(
    (id: string) => {
      if (armed.current && p.sound) playEffect(id);
    },
    [p.sound],
  );
  return (
    <div style={{ display: "contents" }} onClickCapture={guard} onTouchEndCapture={e => { if(e.touches.length===0 && e.changedTouches.length===1) armSound(e.nativeEvent); }}>
      {resume && !run.archiveScene &&
      (returningDice || !p.completed || p.data.replaying === true) &&
      p.furthestId !== card.scenes[0].id ? (
        <StoryShell labels={labels.header} onBookmarks={bookmarkAction} sound={p.sound} soundAvailable={soundAvailable} onSound={toggle}>
        <main className="gc-station">
          <span aria-hidden="true" className="gc-seal">
            ✧
          </span>
          <div className="gc-label">{labels.resume.kicker}</div>
          <h1>{returningDice ? labels.resume.diceTitle : labels.resume.title}</h1>
          <p>{returningDice ? labels.resume.diceDescription : labels.resume.description}</p>
          <button
            className="gc-button"
            onClick={(e) => {
              if (soundAvailable && p.sound) {
                armed.current = setAudioEnabled(true, e.nativeEvent);
              }
              setResume(false);
              clearResumeMarker();
            }}
          >
            {labels.resume.continueAction}
          </button>
          <button
            className="gc-button gc-quiet"
            onClick={restart}
          >
            {labels.resume.restartAction}
          </button>
        </main>
        </StoryShell>
      ) : (
        <StoryShell
          labels={labels.header}
          onBack={index > 0 ? back : undefined}
          onBookmarks={bookmarkAction}
          sound={p.sound}
          soundAvailable={soundAvailable}
          onSound={toggle}
        >
          <Content
            key={scene.id + ":" + replay}
            scene={scene}
            progress={p}
            next={() => dispatch({ type: "next", from: scene.id })}
            back={back}
            go={(id) => setP((old) => visibleScene(old) === "keepsakes" ? openBookmark(card, old, id) : transition(card, old, {type:"go",id}))}
            restart={restart}
            mark={(id) => dispatch({ type: "mark", id })}
            setData={(key, value) => dispatch({ type: "data", key, value })}
            effect={effect}
            openDice={card.slug === "winter-tavern" ? openDice : undefined}
          />
        </StoryShell>
      )}
      {diceWarning && <DiceStorageDialog onClose={() => setDiceWarning(false)} url={`${diceURL}&separate=1`} />}
      {import.meta.env.DEV && debug && Workshop && (
        <Suspense fallback={null}>
          <Workshop
            card={card}
            progress={p}
            go={(id) => {
              setP((old) => previewAt(card, id, old));
              setReplay((k) => k + 1);
            }}
            reset={() => {
              dispatch({ type: "reset" });
              setReplay((k) => k + 1);
            }}
            replay={() => {
              setP((old) => previewAt(card, old.sceneId, old));
              setReplay((k) => k + 1);
            }}
            soundAvailable={soundAvailable}
            toggle={toggle}
            sound={p.sound}
          />
        </Suspense>
      )}
    </div>
  );
}
export default function App() {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  const path = location.pathname;
  if (base && path !== base && !path.startsWith(base + "/"))
    return <Station missing />;
  const route = path
    .slice(base.length)
    .replace(/\/index\.html$/, "/")
    .replace(/\/+$/, "");
  if (!route) return <Station />;
  const m = /^\/cards\/([a-z0-9-]+)$/.exec(route);
  const card = m && cards.find((c) => c.slug === m[1]);
  return card ? (
    <CardStage key={card.id} card={card} Content={rendererFor(card.id)} />
  ) : (
    <Station missing />
  );
}
