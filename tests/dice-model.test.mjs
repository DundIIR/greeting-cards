import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DIE_KINDS,
  DIE_LABELS,
  MAX_DICE,
  single,
  percentile,
  combo,
  advantage,
  disadvantage,
  roll,
  labelSpec,
  formatFace,
  restoreRoll,
} from "../src/dice/model.ts";
import {
  createDiceStore,
  DICE_STORAGE_KEY,
  HISTORY_LIMIT,
} from "../src/dice/storage.ts";

function seq(...words) {
  let index = 0;
  return () => {
    assert.ok(index < words.length, "unexpected additional draw");
    return words[index++];
  };
}
const each = { d4: 4, d6: 6, d8: 8, d10: 10, percent: 10, d12: 12, d20: 20 };
for (const kind of DIE_KINDS) {
  test(
    kind + " maps each allowed residue exactly once to the face and game value",
    () => {
      const faces = [],
        values = [];
      for (let n = 0; n < each[kind]; n++) {
        const expected =
          kind === "percent" ? n * 10 : kind === "d10" ? n : n + 1;
        const value = kind === "d10" && n === 0 ? 10 : expected;
        const result = roll(single(kind), seq(n));
        assert.equal(result.faces[0].face, expected);
        assert.equal(result.faces[0].value, value);
        assert.equal(result.total, value);
        faces.push(expected);
        values.push(value);
      }
      assert.equal(new Set(faces).size, each[kind]);
      assert.equal(new Set(values).size, each[kind]);
    },
  );
}
test("discard incomplete upper intervals; last valid sample accepted", () => {
  const N = 2 ** 32;
  for (const kind of DIE_KINDS) {
    const size = each[kind],
      limit = N - (N % size);
    const raw = limit < N ? [N - 1, limit, limit - 1] : [limit - 1];
    assert.equal(
      roll(single(kind), seq(...raw)).faces[0].face,
      kind === "percent" ? 90 : kind === "d10" ? 9 : size,
    );
  }
});
test("browser API produces valid draws; absence of statistical assertion is deliberate", () => {
  const result = roll(single("d20"));
  assert.ok(result.total >= 1 && result.total <= 20);
});
test("all 100 percentile pairs are unique, 00+0=100; each sample drawn separately", () => {
  const totals = new Set();
  for (let a = 0; a < 10; a++)
    for (let b = 0; b < 10; b++) {
      const r = roll(percentile(), seq(a, b));
      assert.deepEqual(
        r.faces.map((f) => f.value),
        [a * 10, b],
      );
      assert.equal(r.total, 10 * a + b || 100);
      totals.add(r.total);
    }
  assert.equal(totals.size, 100);
  assert.equal(formatFace("percent", 0), "00");
  assert.equal(formatFace("d10", 0), "0");
});
test("both D20s preserved and selected before modifier; ties have one winner", () => {
  for (const [factory, reverse] of [
    [advantage, false],
    [disadvantage, true],
  ]) {
    for (const [a, b] of [
      [1, 20],
      [20, 1],
      [9, 9],
      [7, 15],
    ]) {
      const selected = reverse ? Math.min(a, b) : Math.max(a, b);
      const r = roll(factory(-3), seq(a - 1, b - 1));
      assert.deepEqual(
        r.faces.map((f) => f.face),
        [a, b],
      );
      assert.deepEqual(
        r.faces.filter((f) => f.selected).map((f) => f.face),
        [selected],
      );
      if (a === b) assert.ok(r.faces[0].selected);
      assert.equal(r.total, selected - 3);
      assert.equal(
        r.natural,
        selected === 20 || selected === 1 ? selected : undefined,
      );
    }
  }
});
test("natural uses only raw score of a D20 check, not a +/- total", () => {
  assert.equal(roll(single("d20", 8), seq(11)).natural, undefined);
  assert.equal(roll(single("d20", -19), seq(19)).natural, 20);
  assert.equal(roll(combo([{ kind: "d20", count: 1 }], 4), seq(0)).natural, 1);
  assert.equal(roll(single("d4"), seq(0)).natural, undefined);
});
test("combination rolls every requested die independently, supports negatives and zeroes", () => {
  const terms = [
    { kind: "d6", count: 2 },
    { kind: "d4", count: 1 },
  ];
  const s = combo(terms, 3);
  assert.equal(labelSpec(s), "2D6 + D4 + 3");
  assert.equal(roll(s, seq(4, 1, 3)).total, 14);
  const ten = roll(combo([{ kind: "d10", count: 4 }], -2), seq(0, 0, 0, 0));
  assert.deepEqual(
    ten.faces.map((f) => f.value),
    [10, 10, 10, 10],
  );
  assert.equal(ten.total, 38);
  assert.equal(roll(single("d4", -6), seq(0)).total, -5);
  terms[0].count = 9;
  assert.equal(s.terms[0].count, 2);
  assert.equal(labelSpec(percentile()), "D100");
  assert.equal(DIE_LABELS.percent, "D%");
});
test("allowed repeats including all crits and maximum combination; IDs unique and no history dependency", () => {
  const s = combo([{ kind: "d20", count: MAX_DICE }]);
  const a = roll(s, () => 19),
    b = roll(s, () => 19);
  assert.equal(a.total, 400);
  assert.deepEqual(a.faces, b.faces);
  assert.notEqual(a.id, b.id);
});
test("invalid kinds, counts, combined cap, mode/terms and unsafe numeric inputs rejected before RNG", () => {
  const invalid = [
    [],
    [{ kind: "d6", count: 0 }],
    [{ kind: "d6", count: -1 }],
    [{ kind: "d6", count: 2.5 }],
    [{ kind: "d7", count: 1 }],
    [{ kind: "__proto__", count: 1 }],
    [
      { kind: "d4", count: 12 },
      { kind: "d6", count: 9 },
    ],
  ];
  for (const terms of invalid) assert.throws(() => combo(terms), RangeError);
  for (const m of [1.25, NaN, Infinity, Number.MAX_SAFE_INTEGER])
    assert.throws(() => single("d6", m), RangeError);
  let draws = 0;
  const p = percentile();
  for (const s of [
    { ...p, modifier: 1 },
    { ...p, terms: [...p.terms].reverse() },
    { ...p, mode: "advantage" },
    { ...p, mode: "single" },
    { ...p, mode: "unknown" },
  ])
    assert.throws(() => roll(s, () => ++draws), RangeError);
  assert.equal(draws, 0);
  for (const n of [-1, 2 ** 32, 0.5, NaN])
    assert.throws(() => roll(single("d6"), () => n), RangeError);
});
test("saved rolls validate and recompute totals, selected, natural and value without drawing new faces", () => {
  const r = roll(disadvantage(5), seq(1, 19));
  const wrong = structuredClone(r);
  wrong.total = -123;
  wrong.natural = 20;
  for (const f of wrong.faces) {
    f.value = -3;
    f.selected = !f.selected;
  }
  assert.deepEqual(restoreRoll(wrong), r);
  for (const invalid of [
    { ...r, id: "" },
    { ...r, timestamp: -1 },
    { ...r, faces: [] },
    { ...r, faces: [...r.faces, r.faces[0]] },
    { ...r, faces: [{ kind: "d20", face: 0 }, r.faces[1]] },
    { ...r, faces: [{ kind: "d4", face: 1 }, r.faces[1]] },
  ]) {
    assert.equal(restoreRoll(invalid), null);
  }
});
function shelf() {
  const data = new Map();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
  };
}
test("save most recent 50 with original spec and timestamps; clearing only history; claim, prefs and lifetime count remain", () => {
  const db = shelf();
  db.setItem("tavern-story", "untouched");
  const s = createDiceStore(() => db),
    rows = [];
  assert.equal(s.getDiceState().history.length, 0);
  assert.equal(s.getDiceState().claimed, false);
  s.claimDice();
  s.updateDiceSettings({ sound: false, fast: true });
  for (let i = 0; i < 55; i++) {
    const r = roll(single("d6", i), () => 0);
    rows.unshift(r);
    s.recordRoll(r);
  }
  s.recordRoll(rows[0]);
  const s2 = createDiceStore(() => db),
    state = s2.getDiceState();
  assert.equal(state.rollsCompleted, 55);
  assert.deepEqual(state.history, rows.slice(0, HISTORY_LIMIT));
  const cleared = s2.clearDiceHistory();
  assert.deepEqual(cleared.history, []);
  assert.deepEqual(cleared.settings, {
    sound: false,
    fast: true,
    effects: true,
  });
  assert.equal(cleared.claimed, true);
  assert.equal(cleared.rollsCompleted, 55);
  assert.equal(db.getItem("tavern-story"), "untouched");
});
test("malformed state is isolated; per-row salvage, boolean normalization, version check, deduplication", () => {
  const db = shelf(),
    s = createDiceStore(() => db),
    r = roll(single("d4"), () => 0);
  db.setItem(DICE_STORAGE_KEY, "broken");
  assert.equal(s.getDiceState().rollsCompleted, 0);
  db.setItem(DICE_STORAGE_KEY, JSON.stringify({ version: 2, claimed: true }));
  assert.equal(s.getDiceState().claimed, false);
  db.setItem(
    DICE_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      history: [{}, r, r],
      rollsCompleted: -5,
      claimed: "yes",
      settings: { effects: false, fast: "no" },
    }),
  );
  const state = s.getDiceState();
  assert.deepEqual(state.history, [r]);
  assert.equal(state.rollsCompleted, 1);
  assert.deepEqual(state.settings, {
    sound: true,
    effects: false,
    fast: false,
  });
  assert.equal(state.claimed, false);
});
test("blocked storage access and quota refusal retain active-session history in memory", () => {
  const r = roll(percentile(), seq(6, 0));
  for (const get of [
    () => {
      throw Error("disabled");
    },
    () => undefined,
    () => ({
      getItem: () => null,
      setItem: () => {
        throw Error("quota");
      },
    }),
  ]) {
    const s = createDiceStore(get);
    s.claimDice();
    s.recordRoll(r);
    const snapshot = s.getDiceState();
    snapshot.history[0].faces[0].face = -1;
    assert.deepEqual(s.getDiceState().history, [r]);
    assert.equal(s.getDiceState().claimed, true);
  }
});

test("mixed batches expose each raw D20 special, with one short effect in display order", () => {
  const spec = combo(
    [
      { kind: "d6", count: 1 },
      { kind: "d20", count: 2 },
    ],
    5,
  );
  const r = roll(spec, seq(3, 19, 0));
  assert.equal(r.natural, 20);
  assert.equal(r.total, 30);
  assert.deepEqual(
    r.faces.map((f) => f.natural),
    [undefined, 20, 1],
  );
  const unkept = roll(disadvantage(), seq(6, 19));
  assert.equal(unkept.natural, undefined);
  assert.equal(unkept.faces[1].natural, 20);
});

test("fresh dice profiles have sound on; explicit sound off survives reloads and unrelated changes", () => {
  const db = shelf();
  const first = createDiceStore(() => db);
  assert.equal(first.getDiceState().settings.sound, true);
  first.updateDiceSettings({ sound: false });
  first.claimDice();
  first.updateDiceSettings({ fast: true });
  const next = createDiceStore(() => db);
  assert.equal(next.getDiceState().settings.sound, false);
  next.clearDiceHistory();
  assert.equal(next.getDiceState().settings.sound, false);
  next.updateDiceSettings({ sound: true });
  assert.equal(createDiceStore(() => db).getDiceState().settings.sound, true);
});
