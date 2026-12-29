import { transition } from "../engine/progress.ts";
import type { CardConfig, Progress } from "../engine/types.ts";

export const isArchiveVisit = (p: Progress): boolean =>
  p.completed && p.data.archiveReturn === true && ["deck-story", "die", "globe"].includes(p.sceneId);

/** Same conditions as the original footer return; never available before completion. */
export const canReturnToBookmarks = (card: CardConfig, p: Progress): boolean =>
  card.slug === "winter-tavern" && p.completed && p.sceneId !== "keepsakes" &&
  (isArchiveVisit(p) || p.data.replaying === true);

/** Returning is an atomic navigation/change of mode rather than separate writes. */
export function returnToBookmarks(card: CardConfig, p: Progress, from: string): Progress {
  if (p.sceneId !== from || !canReturnToBookmarks(card, p)) return p;
  return {
    ...transition(card, p, { type: "go", id: "keepsakes" }),
    data: { ...p.data, replaying: false, archiveReturn: false },
  };
}
/** Back from an archive visit returns to its source, not a story neighbour. */
export function storyBack(card: CardConfig, p: Progress, from: string): Progress {
  if (p.sceneId !== from) return p;
  return card.slug === "winter-tavern" && isArchiveVisit(p)
    ? returnToBookmarks(card, p, from)
    : transition(card, p, { type: "back", from });
}
