/** Keep the second tap of a double/triple click from activating an entirely new page underneath the finger.
 * No global touch/scroll listeners and no debounce on stable controls (e.g. HP).
 * Capture only activities on a button, not dragging/scrolling, layout or keyboard navigation. */
export type Tap = { at: number; x: number; y: number; view: string };
export const REPEAT_WINDOW_MS = 420;
export function isCarryover(last: Tap | null, tap: Tap): boolean {
  return (
    !!last &&
    tap.view !== last.view &&
    tap.at >= last.at &&
    tap.at - last.at < REPEAT_WINDOW_MS &&
    Math.hypot(tap.x - last.x, tap.y - last.y) <= 44
  );
}
