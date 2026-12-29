/** Fair tabletop dice. This module has no dependency on the scripted story die. */
export const DIE_KINDS = [
  "d4",
  "d6",
  "d8",
  "d10",
  "percent",
  "d12",
  "d20",
] as const;
export type DieKind = (typeof DIE_KINDS)[number];
export const DIE_LABELS: Record<DieKind, string> = {
  d4: "D4",
  d6: "D6",
  d8: "D8",
  d10: "D10",
  percent: "D%",
  d12: "D12",
  d20: "D20",
};
const sides: Record<DieKind, number> = {
  d4: 4,
  d6: 6,
  d8: 8,
  d10: 10,
  percent: 10,
  d12: 12,
  d20: 20,
};
export const MAX_DICE = 20;
export interface RollTerm {
  kind: DieKind;
  count: number;
}
export interface RollSpec {
  mode: "single" | "percentile" | "combo" | "advantage" | "disadvantage";
  terms: RollTerm[];
  modifier: number;
}
export interface RollFace {
  kind: DieKind;
  face: number;
  value: number;
  selected?: boolean;
  natural?: 1 | 20;
}
export interface RollResult {
  id: string;
  timestamp: number;
  spec: RollSpec;
  faces: RollFace[];
  total: number;
  natural?: 1 | 20;
}

function invalid(message = "Некорректный набор броска."): never {
  throw new RangeError(message);
}
export function isDieKind(value: unknown): value is DieKind {
  return (
    typeof value === "string" &&
    (DIE_KINDS as readonly string[]).includes(value)
  );
}
function obj(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object";
}
function integer(v: unknown): v is number {
  return typeof v === "number" && Number.isSafeInteger(v);
}

// Validate before drawing entropy; never silently truncate a combination or modifier.
function readSpec(raw: unknown): RollSpec {
  if (
    !obj(raw) ||
    !Array.isArray(raw.terms) ||
    !raw.terms.length ||
    raw.terms.length > MAX_DICE ||
    !integer(raw.modifier) ||
    Math.abs(raw.modifier) > Number.MAX_SAFE_INTEGER - MAX_DICE * 90
  )
    invalid();
  let n = 0;
  const terms: RollTerm[] = [];
  for (const t of raw.terms) {
    if (
      !obj(t) ||
      !isDieKind(t.kind) ||
      !integer(t.count) ||
      t.count <= 0 ||
      t.count > MAX_DICE
    )
      invalid();
    n += t.count;
    if (n > MAX_DICE)
      invalid("За один бросок можно бросить не более 20 кубиков.");
    terms.push({ kind: t.kind, count: t.count });
  }
  const mode = raw.mode;
  if (mode === "single") {
    if (n !== 1) invalid();
  } else if (mode === "percentile") {
    if (
      n !== 2 ||
      terms.length !== 2 ||
      terms[0].kind !== "percent" ||
      terms[1].kind !== "d10" ||
      raw.modifier !== 0
    )
      invalid();
  } else if (mode === "advantage" || mode === "disadvantage") {
    if (n !== 2 || terms.length !== 1 || terms[0].kind !== "d20") invalid();
  } else if (mode !== "combo") invalid();
  return { mode, terms, modifier: raw.modifier };
}

export function single(kind: DieKind, modifier = 0): RollSpec {
  return readSpec({ mode: "single", terms: [{ kind, count: 1 }], modifier });
}
export function percentile(): RollSpec {
  return {
    mode: "percentile",
    terms: [
      { kind: "percent", count: 1 },
      { kind: "d10", count: 1 },
    ],
    modifier: 0,
  };
}
export function combo(terms: RollTerm[], modifier = 0): RollSpec {
  return readSpec({ mode: "combo", terms, modifier });
}
export function advantage(modifier = 0): RollSpec {
  return readSpec({
    mode: "advantage",
    terms: [{ kind: "d20", count: 2 }],
    modifier,
  });
}
export function disadvantage(modifier = 0): RollSpec {
  return readSpec({
    mode: "disadvantage",
    terms: [{ kind: "d20", count: 2 }],
    modifier,
  });
}

export function formatFace(kind: DieKind, face: number): string {
  return kind === "percent" && face === 0 ? "00" : String(face);
}
export function labelSpec(s: RollSpec): string {
  const title =
    s.mode === "percentile"
      ? "D100"
      : s.mode === "advantage"
        ? "D20 · Преимущество"
        : s.mode === "disadvantage"
          ? "D20 · Помеха"
          : s.terms
              .map(
                (t) =>
                  (t.count > 1 ? String(t.count) : "") + DIE_LABELS[t.kind],
              )
              .join(" + ");
  return (
    title +
    (s.modifier > 0
      ? " + " + s.modifier
      : s.modifier < 0
        ? " − " + Math.abs(s.modifier)
        : "")
  );
}

const SPACE = 2 ** 32;
function cryptoWord(): number {
  const crypto = globalThis.crypto;
  if (!crypto?.getRandomValues)
    throw new Error(
      "В этом браузере нет безопасного генератора случайных чисел.",
    );
  return crypto.getRandomValues(new Uint32Array(1))[0];
}
function index(size: number, next: () => number): number {
  const limit = SPACE - (SPACE % size);
  for (;;) {
    const x = next();
    if (!Number.isInteger(x) || x < 0 || x >= SPACE)
      invalid("Ожидалось беззнаковое 32-битное число.");
    if (x < limit) return x % size;
  }
}
function applyFaces(
  spec: RollSpec,
  rawFaces: unknown[],
): Omit<RollResult, "id" | "timestamp"> {
  const faces: RollFace[] = [];
  for (const term of spec.terms)
    for (let i = 0; i < term.count; i++) {
      const face = rawFaces[faces.length],
        kind = term.kind;
      if (!integer(face)) invalid();
      const offset =
        kind === "percent" ? face / 10 : kind === "d10" ? face : face - 1;
      if (!Number.isInteger(offset) || offset < 0 || offset >= sides[kind])
        invalid();
      faces.push({
        kind,
        face,
        ...(kind === "d20" && (face === 1 || face === 20)
          ? { natural: face }
          : {}),
        value:
          kind === "d10" && face === 0 && spec.mode !== "percentile"
            ? 10
            : face,
      });
    }
  if (rawFaces.length !== faces.length) invalid();
  if (spec.mode === "advantage" || spec.mode === "disadvantage") {
    // A tie selects the first physical die, but neither result is hidden.
    const first =
      spec.mode === "advantage"
        ? faces[0].value >= faces[1].value
        : faces[0].value <= faces[1].value;
    faces[0].selected = first;
    faces[1].selected = !first;
  }
  const scoring = faces.filter((f) => f.selected !== false);
  const sum = scoring.reduce((a, f) => a + f.value, 0);
  const total =
    spec.mode === "percentile" && sum === 0 ? 100 : sum + spec.modifier;
  // Only a kept D20 triggers the roll-level effect. If a batch contains several
  // special faces, use the first in display order; each remains visible on its die.
  const natural = scoring.find((f) => f.natural)?.natural;
  return {
    spec,
    faces,
    total,
    ...(natural ? { natural } : {}),
  };
}

let serial = 0;
export function roll(
  raw: RollSpec,
  nextUint32: () => number = cryptoWord,
): RollResult {
  const spec = readSpec(raw),
    rawFaces: number[] = [];
  for (const { kind, count } of spec.terms)
    for (let i = 0; i < count; i++) {
      const n = index(sides[kind], nextUint32);
      rawFaces.push(kind === "percent" ? n * 10 : kind === "d10" ? n : n + 1);
    }
  const timestamp = Date.now();
  // randomUUID is secure-context-only. On a LAN HTTP origin, combine time, sequence and a crypto word.
  const id =
    globalThis.crypto?.randomUUID?.() ??
    [
      timestamp.toString(36),
      (++serial).toString(36),
      cryptoWord().toString(36),
    ].join("-");
  return { id, timestamp, ...applyFaces(spec, rawFaces) };
}

/** Decode untrusted browser storage: reconstruct derived values and ignore extraneous fields. */
export function restoreRoll(raw: unknown): RollResult | null {
  try {
    if (
      !obj(raw) ||
      typeof raw.id !== "string" ||
      !raw.id ||
      raw.id.length > 128 ||
      !integer(raw.timestamp) ||
      raw.timestamp < 0 ||
      raw.timestamp > 8.64e15 ||
      !Array.isArray(raw.faces) ||
      !raw.faces.length ||
      raw.faces.length > MAX_DICE
    )
      return null;
    const spec = readSpec(raw.spec);
    const result = applyFaces(
      spec,
      raw.faces.map((f) => (obj(f) ? f.face : null)),
    );
    for (let i = 0; i < result.faces.length; i++) {
      if (raw.faces[i]?.kind !== result.faces[i].kind) return null;
    }
    return { id: raw.id, timestamp: raw.timestamp, ...result };
  } catch {
    return null;
  }
}
