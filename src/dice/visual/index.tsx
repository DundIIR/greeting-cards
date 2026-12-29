import { useLayoutEffect, useRef } from "react";
import { DIE_LABELS, formatFace } from "../model";
import type { DieKind, RollFace } from "../model";
import { paintDie } from "./paint";
import { poseAt, rethrowPose, type ThrowPose } from "./geometry";
import { diceCopy as t } from "../copy";
import "./visual.css";

type Tick = (now: number) => boolean;
const live = new Set<Tick>();
let frame: number | undefined;
function advance(now: number) {
  frame = undefined;
  for (const fn of live) if (!fn(now)) live.delete(fn);
  if (live.size) frame = requestAnimationFrame(advance);
}
function animate(fn: Tick) {
  live.add(fn);
  if (frame === undefined) frame = requestAnimationFrame(advance);
  return () => {
    live.delete(fn);
    if (!live.size && frame !== undefined) {
      cancelAnimationFrame(frame);
      frame = undefined;
    }
  };
}
function seedOf(id: string | number | undefined) {
  let x = 0;
  for (const c of String(id ?? ""))
    x = (Math.imul(x, 31) + c.charCodeAt(0)) >>> 0;
  return x;
}
let motionQuery: MediaQueryList | undefined;
function reduced() {
  motionQuery ??= window.matchMedia?.("(prefers-reduced-motion: reduce)");
  return motionQuery?.matches ?? false;
}
export type DieViewProps = {
  kind: DieKind;
  face: number;
  rollId?: string | number;
  duration?: number;
  rolling?: boolean;
  rethrowKey?: number;
  className?: string;
};
type CurrentMotion = {
  kind: DieKind;
  face: number;
  rollId?: string | number;
  rethrowKey: number;
  sample: ThrowPose;
};
export function DieView({
  kind,
  face,
  rollId,
  duration = 1150,
  rolling = false,
  rethrowKey = 0,
  className = "",
}: DieViewProps) {
  const node = useRef<HTMLCanvasElement>(null),
    holder = useRef<HTMLSpanElement>(null),
    motion = useRef<CurrentMotion | null>(null);
  useLayoutEffect(() => {
    const canvas = node.current,
      root = holder.current;
    if (!canvas || !root) return;
    const c = canvas.getContext("2d");
    if (!c) {
      root.dataset.fallback = "true";
      return;
    }
    delete root.dataset.fallback;
    const start = performance.now(),
      seed = seedOf(rollId);
    let elapsed = rolling && !reduced() && duration > 0 ? 0 : 1;
    const last = motion.current;
    const restart =
      rolling &&
      last &&
      last.kind === kind &&
      last.rollId === rollId &&
      last.rethrowKey !== rethrowKey
        ? last.sample
        : null;
    const draw = () => {
      const sample = restart
        ? rethrowPose(kind, face, elapsed, seed, restart)
        : poseAt(kind, face, elapsed, seed);
      paintDie(c, kind, face, elapsed, seed, sample);
      motion.current = { kind, face, rollId, rethrowKey, sample };
    };
    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.min(720, Math.round(width * dpr)),
        h = Math.min(720, Math.round(height * dpr));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      draw();
    };
    const observer =
      typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
    observer?.observe(canvas);
    resize();
    if (!observer) window.addEventListener("resize", resize);
    const stop =
      elapsed < 1
        ? animate((now) => {
            elapsed = reduced()
              ? 1
              : Math.max(0, Math.min(1, (now - start) / duration));
            draw();
            return elapsed < 1;
          })
        : undefined;
    return () => {
      stop?.();
      observer?.disconnect();
      if (!observer) window.removeEventListener("resize", resize);
    };
  }, [kind, face, rollId, duration, rolling, rethrowKey]);
  return (
    <span
      className={"tv-die " + className}
      ref={holder}
      aria-hidden="true"
      data-kind={kind}
      data-face={formatFace(kind, face)}
    >
      <canvas ref={node} />
      <span className="tv-die-fallback">{formatFace(kind, face)}</span>
    </span>
  );
}
export type RollStageProps = {
  faces: readonly RollFace[];
  rolling?: boolean;
  rollId?: string | number;
  duration?: number;
  className?: string;
  rethrowKey?: number;
  onComplete?: (rethrowKey: number) => void;
  onDieTap?: () => void;
  dieTapDisabled?: boolean;
};
export function RollStage({
  faces,
  rolling = false,
  rollId,
  duration = 1150,
  className = "",
  rethrowKey = 0,
  onComplete,
  onDieTap,
  dieTapDisabled = false,
}: RollStageProps) {
  const cb = useRef(onComplete);
  useLayoutEffect(() => {
    cb.current = onComplete;
  }, [onComplete]);
  useLayoutEffect(() => {
    if (!rolling) return;
    let alive = true;
    const timer = window.setTimeout(
      () => {
        if (alive) cb.current?.(rethrowKey);
      },
      reduced() ? 0 : Math.max(0, duration),
    );
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [rollId, duration, rolling, rethrowKey]);
  const tappable = !rolling && !!onDieTap;
  const Seat = tappable ? "button" : "div";
  const shown = faces.slice(0, 6),
    hasChoice =
      faces.some((f) => f.selected === true) &&
      faces.some((f) => f.selected === false);
  return (
    <div
      className={"tv-roll-stage " + className}
      data-count={shown.length}
      role={tappable ? "group" : "img"}
      aria-label={
        rolling
          ? t.table.rollingAria
          : faces
              .map(
                (f) =>
                  DIE_LABELS[f.kind] +
                  ": " +
                  formatFace(f.kind, f.face) +
                  (hasChoice && f.selected ? t.table.keptFaceAria : ""),
              )
              .join("; ")
      }
    >
      {shown.map((f, i) => (
        <Seat
          type={tappable ? "button" : undefined}
          disabled={tappable ? dieTapDisabled : undefined}
          onClick={tappable && !dieTapDisabled ? onDieTap : undefined}
          aria-label={
            tappable
              ? t.controls.repeatRoll +
                ": " +
                DIE_LABELS[f.kind] +
                " " +
                formatFace(f.kind, f.face)
              : undefined
          }
          className="tv-roll-seat"
          key={i}
          data-choice={
            (!rolling && hasChoice && (f.selected ? "kept" : "other")) ||
            undefined
          }
        >
          <DieView
            kind={f.kind}
            face={f.face}
            rolling={rolling}
            duration={duration}
            rethrowKey={rethrowKey}
            rollId={String(rollId ?? 0) + "/" + i}
          />
          {!rolling && hasChoice && f.selected && (
            <span className="tv-kept" aria-hidden="true">
              {t.table.keptFace}
            </span>
          )}
        </Seat>
      ))}
      {faces.length > shown.length && (
        <span className="tv-extras">+{faces.length - shown.length}</span>
      )}
    </div>
  );
}
