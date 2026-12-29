import type { CardConfig, Progress } from "./types";
/** Only the development-only chunk imports this. It uses a separate storage namespace. */
export function previewAt(card: CardConfig, id: string, p: Progress): Progress {
  const i = card.scenes.findIndex((s) => s.id === id);
  if (i < 0) return p;
  const prev = card.scenes.slice(0, i);
  return {
    ...p,
    sceneId: id,
    furthestId: id,
    gifts: prev.flatMap((s) => (s.unlockGift ? [s.unlockGift] : [])),
    flags: prev.flatMap((s) => (s.requires ? [s.requires] : [])),
    data: {},
    completed: i === card.scenes.length - 1,
    bookmarksUnlocked: i === card.scenes.length - 1,
    archiveScene: undefined,
  };
}
