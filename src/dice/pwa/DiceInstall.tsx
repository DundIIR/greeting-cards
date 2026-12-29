import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  canPrompt,
  diceURL,
  markOffer,
  nativePrompt,
  sawOffer,
  standalone,
  subscribeInstall,
  watchOffline,
  type OfflineState,
} from "./runtime";
import { diceCopy as t } from "../copy";
import "./install.css";

export interface DiceInstallProps {
  claimed: boolean;
  rollsCompleted: number;
  open: boolean;
  onClose: () => void;
}
const notes: Record<OfflineState, string> = t.install.offline;
function Glyph({ type }: { type: "share" | "plus" | "mark" }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {type === "share" ? (
        <path d="M12 15V3m-4 4 4-4 4 4M7 10H4.5v11h15V10H17" />
      ) : type === "plus" ? (
        <>
          <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
          <path d="M12 8v8m-4-4h8" />
        </>
      ) : (
        <path d="M6 3.5h12v17l-6-4-6 4z" />
      )}
    </svg>
  );
}
export function DiceInstall({
  claimed,
  rollsCompleted,
  open,
  onClose,
}: DiceInstallProps) {
  const installed = useSyncExternalStore(
    subscribeInstall,
    standalone,
    () => false,
  );
  const native = useSyncExternalStore(subscribeInstall, canPrompt, () => false);
  const [offer, setOffer] = useState(false);
  const [instructions, setInstructions] = useState(false);
  const [offline, setOffline] = useState<OfflineState>("checking");
  const [feedback, setFeedback] = useState("");
  const [manualLink, setManualLink] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const linkField = useRef<HTMLInputElement>(null);
  const localURL = diceURL().href;
  const localPreview = offline === "insecure" || offline === "dev";
  const url = localPreview ? "https://dundiir.github.io/greeting-cards/dice/" : localURL;
  const apple =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(navigator.userAgent);
  useEffect(() => watchOffline(setOffline), []);
  useEffect(() => {
    if (open) {
      markOffer();
      return;
    }
    if (!claimed || rollsCompleted < 3 || installed || sawOffer()) return;
    // Let the player see the result. Never interrupt another roll, sheet, or hidden tab.
    const timer = window.setTimeout(() => {
      if (
        sawOffer() ||
        document.hidden ||
        document.querySelector("dialog[open], .dice-tray--rolling")
      )
        return;
      markOffer();
      setOffer(true);
    }, 1100);
    return () => clearTimeout(timer);
  }, [claimed, rollsCompleted, installed, open]);
  const visible = open || (!installed && (offer || instructions));
  const invite = !open && offer && !instructions && !installed;
  useEffect(() => {
    const d = dialog.current;
    if (visible && d && !d.open) {
      window.dispatchEvent(new Event("dice:offline-check"));
      d.showModal();
    }
    if (!visible && d?.open) d.close();
  }, [visible]);
  useEffect(() => {
    if (manualLink) linkField.current?.select();
  }, [manualLink]);
  function close() {
    setOffer(false);
    setInstructions(false);
    setFeedback("");
    setManualLink(false);
    onClose();
  }
  async function save() {
    setOffer(false);
    setInstructions(true);
    if (!native) return;
    try {
      const accepted = await nativePrompt();
      if (accepted) setFeedback(t.install.feedback.accepted);
    } catch {
      setFeedback(
        t.install.feedback.nativeFallback,
      );
    }
  }
  async function copy() {
    try {
      if (!navigator.clipboard?.writeText) throw Error();
      await navigator.clipboard.writeText(url);
      setFeedback(t.install.feedback.copied);
    } catch {
      // Older browsers / plain-HTTP LAN: try the user's explicit copy gesture.
      // Keep the temporary field inside the open modal (outside nodes are inert).
      const host = dialog.current;
      if (host) {
        const field = document.createElement("textarea");
        const before = document.activeElement;
        field.readOnly = true;
        field.value = url;
        field.tabIndex = -1;
        field.setAttribute("aria-label", t.install.linkLabel);
        field.style.cssText =
          "position:absolute;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
        host.append(field);
        let copied = false;
        try {
          field.focus({ preventScroll: true });
          field.select();
          copied =
            typeof document.execCommand === "function" &&
            document.execCommand("copy");
        } catch {
          /* Show the real, selectable link instead. */
        } finally {
          field.remove();
          if (before instanceof HTMLElement)
            before.focus({ preventScroll: true });
        }
        if (copied) {
          setFeedback(t.install.feedback.copied);
          return;
        }
      }
      setManualLink(true);
      requestAnimationFrame(() => {
        linkField.current?.focus();
        linkField.current?.select();
      });
      setFeedback(t.install.feedback.manualCopy);
    }
  }
  async function share() {
    try {
      await navigator.share({ title: t.app.title, url });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setFeedback(t.install.feedback.shareFailed);
    }
  }
  return (
    <dialog
      className="dice-install"
      ref={dialog}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      aria-labelledby="dice-save-heading"
    >
      <article>
        <header>
          <span>{t.install.kicker}</span>
          <button
            type="button"
            className="dice-install-x"
            aria-label={t.controls.close}
            onClick={close}
          >
            ×
          </button>
        </header>
        <div className="dice-install-body">
          <img
            src={new URL("icon-180.png", localURL).href}
            width="58"
            height="58"
            alt=""
          />
          <h2 id="dice-save-heading">
            {invite
              ? t.install.inviteTitle
              : installed
                ? t.install.installedTitle
                : t.install.saveTitle}
          </h2>
          {invite ? (
            <p>{t.install.inviteDescription}</p>
          ) : null}
          {installed ? (
            <p>{t.install.installedDescription}</p>
          ) : null}
          {!invite && !installed && apple ? (
            <ol>{t.install.iphoneSteps.map((step,index)=><li key={index}><Glyph type={(["share","plus","mark"] as const)[index]??"mark"}/><span>{step.prefix}<b>{step.action}</b>{step.suffix}</span></li>)}</ol>
          ) : null}
          {!invite && !installed && !apple ? (
            <p>
              {android
                ? t.install.android
                : t.install.other}
            </p>
          ) : null}
          <p
            data-offline-status={offline}
            className="dice-install-note"
            aria-live="polite"
          >
            {!invite && offline === "ready"
              ? t.install.offlineReady
              : notes[offline]}
            {localPreview && <> <a className="dice-install-published" href={url} target="_blank" rel="noopener noreferrer">{t.install.publishedLink}</a></>}
          </p>
          {!invite ? (
            <div className="dice-install-links">
              <button type="button" onClick={copy}>
                {t.install.copy}
              </button>
              {typeof navigator.share === "function" ? (
                <button type="button" onClick={share}>
                  {t.install.share}
                </button>
              ) : null}
            </div>
          ) : null}
          {manualLink ? (
            <input
              className="dice-install-address"
              ref={linkField}
              readOnly
              aria-label={t.install.linkLabel}
              value={url}
            />
          ) : null}
          {feedback ? <p role="status">{feedback}</p> : null}
        </div>
        <footer>
          {invite || (native && !installed) ? (
            <button
              type="button"
              className="dice-install-primary"
              onClick={save}
            >
              {t.controls.savePhone}
            </button>
          ) : null}
          <button type="button" onClick={close}>
            {invite ? t.install.later : t.controls.close}
          </button>
        </footer>
      </article>
    </dialog>
  );
}
