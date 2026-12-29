import type { CardConfig, Progress } from "./types.ts";
import { storageKey, unpack, type Store } from "./progress.ts";

/** Explicit changes are the only writes. Tab notifications and restoring state never write it back. */
export function createSession(
  card: CardConfig,
  getStore: () => Store,
  preview = false,
  onOpen: (p: Progress) => Progress = (p) => p,
) {
  const key = storageKey(card, preview);
  type Raw = string | null | undefined; // undefined = storage inaccessible, not an external reset
  const read = (): Raw => {
    try {
      return getStore().getItem(key);
    } catch {
      return undefined;
    }
  };
  let seen = read(),
    now = onOpen(unpack(card, seen ?? null));
  const subs = new Set<() => void>();
  const refresh = () => {
    const latest = read();
    if (latest === undefined || latest === seen) return false;
    seen = latest;
    now = unpack(card, latest);
    return true;
  };
  const notify = () => subs.forEach((fn) => fn());
  return {
    key,
    snapshot: () => now,
    subscribe: (fn: () => void) => {
      subs.add(fn);
      return () => {
        subs.delete(fn);
      };
    },
    // Always reread storage: a stale storage-event payload could already be older than the current value.
    sync: () => {
      if (refresh()) notify();
    },
    /** Cross-document navigation must never sacrifice unsaved in-memory progress. */
    checkpoint: (fn: (old: Progress) => Progress | null): "saved" | "stale" | "unavailable" => {
      const refreshed = refresh(), next = fn(now);
      if (!next) {
        if (refreshed) notify();
        return "stale";
      }
      try {
        const packed = JSON.stringify({ v: 1, cardId: card.id, progress: next });
        getStore().setItem(key, packed);
        if (read() !== packed) throw Error("Checkpoint not retained");
        seen = packed;
      } catch {
        if (refreshed) notify();
        return "unavailable";
      }
      now = next;
      notify();
      return "saved";
    },
    apply: (fn: (old: Progress) => Progress) => {
      const changed = refresh(),
        next = fn(now);
      if (next === now) {
        if (changed) notify();
        return;
      }
      now = next;
      try {
        const packed = JSON.stringify({ v: 1, cardId: card.id, progress: now });
        getStore().setItem(key, packed);
        seen = packed;
      } catch {
        /* Keep this tab usable; a denied storage read is not a request to discard local progress. */
      }
      notify();
    },
  };
}
