import type { CardConfig, DataValue, Progress } from "./types.ts";
export const storageKey = (card: CardConfig, preview = false) =>
  "greeting-cards:version-1:" + card.slug + (preview ? ":preview" : "");
const idx = (card: CardConfig, id: unknown) =>
  card.scenes.findIndex((s) => s.id === id);
export const fresh = (card: CardConfig, sound = true): Progress => ({
  sceneId: card.scenes[0].id,
  furthestId: card.scenes[0].id,
  gifts: [],
  flags: [],
  data: {},
  completed: false,
  bookmarksUnlocked: false,
  sound,
});
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const validKey = (k: unknown): k is string =>
  typeof k === "string" &&
  k.length <= 80 &&
  /^[a-zA-Z0-9][a-zA-Z0-9:_-]*$/.test(k) &&
  !["__proto__", "constructor", "prototype"].includes(k);
const names = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter(validKey))].slice(0, 200) : [];
const safeValue = (v: unknown): v is DataValue =>
  typeof v === "boolean" ||
  (typeof v === "number" && Number.isFinite(v)) ||
  (typeof v === "string" && v.length <= 250);
export function unpack(card: CardConfig, raw: string | null): Progress {
  if (!raw || raw.length > 65536) return fresh(card);
  try {
    const e: unknown = JSON.parse(raw);
    if (!record(e) || e.v !== 1 || e.cardId !== card.id || !record(e.progress))
      return fresh(card);
    const p = e.progress,
      sound = typeof p.sound === "boolean" ? p.sound : true;
    const restoredId = (id: unknown) =>
      typeof id === "string" && card.sceneAliases && Object.hasOwn(card.sceneAliases, id) ? card.sceneAliases[id] : id;
    let max = idx(card, restoredId(p.furthestId)),
      current = idx(card, restoredId(p.sceneId));
    if (max < 0 || current < 0) return fresh(card, sound);
    const listed = names(p.gifts),
      flags = names(p.flags);
    // Broken/obsolete saves may not jump over a missing real-world confirmation.
    for (let i = 0; i < max; i++) {
      const s = card.scenes[i];
      if (
        (s.unlockGift && !listed.includes(s.unlockGift)) ||
        (s.requires && !flags.includes(s.requires))
      ) {
        max = i;
        break;
      }
    }
    current = Math.min(current, max);
    const knownGifts = card.scenes
      .slice(0, max)
      .flatMap((s) => (s.unlockGift ? [s.unlockGift] : []));
    const data = record(p.data)
      ? (Object.fromEntries(
          Object.entries(p.data)
            .slice(0, 128)
            .filter(([k, v]) => validKey(k) && !k.startsWith("page:") && safeValue(v)),
        ) as Record<string, DataValue>)
      : {};
    const completed = p.completed === true && max === card.scenes.length - 1;
    const bookmarksUnlocked = p.bookmarksUnlocked === true || completed;
    const archiveScene = bookmarksUnlocked && card.slug === 'winter-tavern' &&
      (p.archiveScene === 'keepsakes' || p.archiveScene === 'deck-story' || p.archiveScene === 'globe')
      ? p.archiveScene : undefined;
    return {
      sceneId: card.scenes[current].id,
      furthestId: card.scenes[max].id,
      gifts: [...new Set(knownGifts)],
      flags,
      data,
      sound,
      completed,
      bookmarksUnlocked,
      ...(archiveScene ? {archiveScene} : {}),
    };
  } catch {
    return fresh(card);
  }
}
export interface Store {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}
export function readProgress(
  card: CardConfig,
  getStore: () => Store,
  preview = false,
): Progress {
  try {
    return unpack(card, getStore().getItem(storageKey(card, preview)));
  } catch {
    return fresh(card);
  }
}
export function persist(
  card: CardConfig,
  p: Progress,
  getStore: () => Store,
  preview = false,
): void {
  try {
    getStore().setItem(
      storageKey(card, preview),
      JSON.stringify({ v: 1, cardId: card.id, progress: p }),
    );
  } catch {
    /* React state remains usable in memory if storage is unavailable or full. */
  }
}
export type Action =
  | { type: "next"; from: string }
  | { type: "back"; from: string }
  | { type: "go"; id: string }
  | { type: "mark"; id: string }
  | { type: "data"; key: string; value: DataValue }
  | { type: "sound"; value: boolean }
  | { type: "reset" }
  | { type: "replay" };
export function transition(
  card: CardConfig,
  p: Progress,
  action: Action,
): Progress {
  const index = idx(card, p.sceneId),
    high = idx(card, p.furthestId);
  switch (action.type) {
    case "next": {
      if (action.from !== p.sceneId || index === card.scenes.length - 1)
        return p;
      const s = card.scenes[index];
      if (index >= high && s.requires && !p.flags.includes(s.requires))
        return p;
      const n = index + 1,
        id = card.scenes[n].id;
      return {
        ...p,
        sceneId: id,
        furthestId: n > high ? id : p.furthestId,
        completed: p.completed || n === card.scenes.length - 1,
        bookmarksUnlocked: p.bookmarksUnlocked || p.completed || n === card.scenes.length - 1,
        data:
          n === card.scenes.length - 1
            ? { ...p.data, replaying: false, archiveReturn: false }
            : p.data,
        gifts:
          s.unlockGift && !p.gifts.includes(s.unlockGift)
            ? [...p.gifts, s.unlockGift]
            : p.gifts,
      };
    }
    case "back": {
      return action.from === p.sceneId && index > 0
        ? { ...p, sceneId: card.scenes[index - 1].id }
        : p;
    }
    case "go": {
      const i = idx(card, action.id);
      return i >= 0 && i <= high && i !== index
        ? { ...p, sceneId: action.id }
        : p;
    }
    case "mark":
      return validKey(action.id) && !p.flags.includes(action.id)
        ? { ...p, flags: [...p.flags, action.id] }
        : p;
    case "data":
      return validKey(action.key) &&
        !action.key.startsWith("page:") &&
        safeValue(action.value) &&
        p.data[action.key] !== action.value
        ? { ...p, data: { ...p.data, [action.key]: action.value } }
        : p;
    case "sound":
      return p.sound === action.value ? p : { ...p, sound: action.value };
    case "replay":
    case "reset":
      return { ...fresh(card), bookmarksUnlocked: p.bookmarksUnlocked || p.completed };
  }
}
