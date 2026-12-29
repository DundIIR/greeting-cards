import { transition } from "../engine/progress.ts";
import type { CardConfig, Progress } from "../engine/types.ts";

export const visibleScene = (p: Progress): string => p.archiveScene ?? p.sceneId;
export const isArchiveVisit = (p: Progress): boolean =>
  !!p.archiveScene && p.archiveScene !== "keepsakes" ||
  p.completed && p.data.archiveReturn === true && ["deck-story", "die", "globe"].includes(p.sceneId);

/** Only the archive view gets the presentation flags; the real run stays untouched. */
export function storyView(p: Progress): Progress {
  if (!p.archiveScene) return p;
  return { ...p, sceneId: p.archiveScene,
    flags: [...new Set([...p.flags, "globe-revealed"])],
  };
}

export const canReturnToBookmarks = (card: CardConfig, p: Progress): boolean =>
  card.slug === "winter-tavern" && (p.bookmarksUnlocked || p.completed);

export function returnToBookmarks(card: CardConfig, p: Progress, from: string): Progress {
  if (visibleScene(p) !== from || !canReturnToBookmarks(card, p) || from === "keepsakes") return p;
  return { ...p, archiveScene: "keepsakes" };
}

export function openBookmark(card: CardConfig, p: Progress, target: string): Progress {
  if (!canReturnToBookmarks(card, p) || visibleScene(p) !== "keepsakes" ||
      (target !== "deck-story" && target !== "globe")) return p;
  return { ...p, archiveScene: target };
}

export function storyBack(card: CardConfig, p: Progress, from: string): Progress {
  if (visibleScene(p) !== from) return p;
  if (p.archiveScene === "keepsakes") {
    const {archiveScene: _, ...run} = p;
    return run;
  }
  if (isArchiveVisit(p)) return returnToBookmarks(card, p, from);
  return transition(card, p, { type: "back", from });
}
