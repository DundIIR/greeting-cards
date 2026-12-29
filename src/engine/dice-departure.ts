import { transition } from "./progress.ts";
import type { CardConfig, Progress } from "./types.ts";

/** A digital gift is optional. Only the two approved card actions can make a
 * checkpoint. Advancing beyond the lucky die must NOT confirm parcel III. */
export function prepareDiceDeparture(card: CardConfig, progress: Progress, from: string): Progress | null {
  if (card.slug !== "winter-tavern") return null;
  if (progress.archiveScene) return progress.archiveScene === "keepsakes" && from === "keepsakes" && progress.bookmarksUnlocked ? progress : null;
  if (progress.sceneId !== from) return null;
  if (from === "keepsakes") return progress.completed ? progress : null;
  if (from !== "die" || !progress.flags.includes("rolled")) return null;
  if (progress.completed && progress.data.archiveReturn === true) {
    return { ...transition(card, progress, { type: "go", id: "keepsakes" }), data: { ...progress.data, archiveReturn: false } };
  }
  const next = transition(card, progress, { type: "next", from: "die" });
  return next.sceneId === "parcel-iii" ? next : null;
}