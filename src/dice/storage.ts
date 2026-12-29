import { restoreRoll, type RollResult } from "./model.ts";
import { isDicePreview } from "./origin.ts";

export const DICE_STORAGE_KEY = "tavern-dice:v1";
export const HISTORY_LIMIT = 50;
export interface DiceSettings {
  sound: boolean;
  effects: boolean;
  fast: boolean;
}
export interface DiceState {
  history: RollResult[];
  settings: DiceSettings;
  claimed: boolean;
  rollsCompleted: number;
}
type Shelf = Pick<Storage, "getItem" | "setItem">;
const defaults = (): DiceState => ({
  history: [],
  settings: { sound: true, effects: true, fast: false },
  claimed: false,
  rollsCompleted: 0,
});
function obj(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === "object" && raw !== null;
}
function settings(s: DiceSettings, patch: unknown): DiceSettings {
  const dst = { ...s };
  if (obj(patch))
    for (const key of ["sound", "effects", "fast"] as const) {
      if (typeof patch[key] === "boolean") dst[key] = patch[key];
    }
  return dst;
}
function decode(serialized: string | null): DiceState {
  if (!serialized || serialized.length > 256_000) return defaults();
  try {
    const raw: unknown = JSON.parse(serialized);
    if (!obj(raw) || raw.version !== 1) return defaults();
    const seen = new Set<string>();
    const history: RollResult[] = [];
    if (Array.isArray(raw.history))
      for (const item of raw.history) {
        const row = restoreRoll(item);
        if (!row || seen.has(row.id)) continue;
        seen.add(row.id);
        history.push(row);
        if (history.length >= HISTORY_LIMIT) break;
      }
    const completed =
      typeof raw.rollsCompleted === "number" &&
      Number.isSafeInteger(raw.rollsCompleted)
        ? raw.rollsCompleted
        : 0;
    return {
      history,
      settings: settings(defaults().settings, raw.settings),
      claimed: raw.claimed === true,
      rollsCompleted: Math.max(history.length, completed, 0),
    };
  } catch {
    return defaults();
  }
}

/** Scoped persistence. Storage can be unavailable (privacy mode/quotas); gameplay must still work. */
export function createDiceStore(
  storage: () => Shelf | undefined = () => globalThis.localStorage,
  preview = false,
) {
  const key = preview ? `${DICE_STORAGE_KEY}:preview` : DICE_STORAGE_KEY;
  let snapshot: string | null = null,
    memoryOnly = false;
  function getDiceState(): DiceState {
    if (!memoryOnly) {
      try {
        const shelf = storage();
        if (shelf) snapshot = shelf.getItem(key);
      } catch {
        memoryOnly = true;
      }
    }
    // Returning fresh objects prevents accidental mutation of the in-memory fallback or another consumer.
    return decode(snapshot);
  }
  function change(fn: (s: DiceState) => void): DiceState {
    const s = getDiceState();
    fn(s);
    snapshot = JSON.stringify({ version: 1, ...s });
    if (!memoryOnly) {
      try {
        const shelf = storage();
        if (shelf) shelf.setItem(key, snapshot);
        else memoryOnly = true;
      } catch {
        memoryOnly = true;
      }
    }
    return s;
  }
  return {
    getDiceState,
    recordRoll(result: RollResult): DiceState {
      const entry = restoreRoll(result);
      if (!entry) throw new RangeError("Некорректная запись броска.");
      return change((s) => {
        if (s.history.some((r) => r.id === entry.id)) return;
        s.history = [entry, ...s.history.slice(0, HISTORY_LIMIT - 1)];
        s.rollsCompleted = Math.min(
          Number.MAX_SAFE_INTEGER,
          s.rollsCompleted + 1,
        );
      });
    },
    updateDiceSettings(patch: Partial<DiceSettings>): DiceState {
      return change((s) => {
        s.settings = settings(s.settings, patch);
      });
    },
    claimDice(): DiceState {
      return change((s) => {
        s.claimed = true;
      });
    },
    clearDiceHistory(): DiceState {
      return change((s) => {
        s.history = [];
      });
    },
  };
}
export const {
  getDiceState,
  recordRoll,
  updateDiceSettings,
  claimDice,
  clearDiceHistory,
} = createDiceStore(undefined, isDicePreview());
