import test from "node:test";
import assert from "node:assert/strict";
import {
  fresh,
  transition,
  readProgress,
  persist,
  storageKey,
  unpack,
} from "../src/engine/progress.ts";
const card = {
  id: "winter",
  slug: "test-winter",
  theme: "winter",
  title: "Письмо",
  scenes: [
    { id: "door", title: "Door" },
    { id: "parcel", title: "Parcel", unlockGift: "one" },
    { id: "ring", title: "Ring", requires: "tried" },
    { id: "end", title: "End" },
  ],
};
const run = (p, ...actions) =>
  actions.reduce((s, a) => transition(card, s, a), p);
const n = (id) => ({ type: "next", from: id });
const start = () => fresh(card);
test("fresh & slug-isolated keys with a separate preview namespace", () => {
  assert.equal(start().sceneId, "door");
  assert.equal(start().sound, true);
  assert.notEqual(storageKey(card), storageKey({ ...card, slug: "different" }));
  assert.notEqual(storageKey(card), storageKey(card, true));
});
test("refuses locked scenes, unknown destinations, and stale double activations", () => {
  const p = start();
  assert.equal(run(p, { type: "go", id: "end" }), p);
  assert.equal(run(p, { type: "go", id: "missing" }), p);
  assert.equal(run(p, n("door"), n("door")).sceneId, "parcel");
});
test("confirmation of parcel is required, interaction gate and backtracking are stable", () => {
  const p = run(start(), n("door"), n("parcel"));
  assert.deepEqual(p.gifts, ["one"]);
  assert.equal(run(p, n("ring")), p);
  const end = run(p, { type: "mark", id: "tried" }, n("ring"));
  assert.equal(end.completed, true);
  const revisit = run(end, { type: "go", id: "parcel" }, n("parcel"));
  assert.equal(revisit.furthestId, "end");
  assert.deepEqual(revisit.gifts, ["one"]);
});
test("persistence restores stable data/flags/sound and never leaks debug state", () => {
  const mem = new Map();
  const api = () => ({
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, v),
  });
  const p = run(
    start(),
    n("door"),
    n("parcel"),
    { type: "data", key: "hp", value: 17 },
    { type: "sound", value: true },
  );
  persist(card, p, api);
  assert.deepEqual(readProgress(card, api), p);
  assert.deepEqual(readProgress(card, api, true), start());
  assert.deepEqual(run(p, { type: "reset" }), fresh(card, true));
});
test("corrupt, incomplete, obsolete and foreign blobs recover without revealing later gifts", () => {
  for (const x of [
    "invalid",
    "{}",
    "null",
    JSON.stringify({ v: 0, cardId: "winter", progress: start() }),
    JSON.stringify({
      v: 1,
      cardId: "other",
      progress: { ...start(), sceneId: "end", furthestId: "end" },
    }),
  ])
    assert.deepEqual(unpack(card, x), start());
  const packed = (p) => JSON.stringify({ v: 1, cardId: "winter", progress: p });
  assert.equal(
    unpack(
      card,
      packed({
        ...start(),
        sceneId: "end",
        furthestId: "end",
        completed: true,
      }),
    ).sceneId,
    "parcel",
  );
  assert.equal(
    unpack(
      card,
      packed({ ...start(), gifts: ["one"], sceneId: "end", furthestId: "end" }),
    ).sceneId,
    "ring",
  );
});
test("with storage denied the in-memory interaction remains usable", () => {
  const no = () => {
    throw new Error("denied");
  };
  assert.deepEqual(readProgress(card, no), start());
  const p = run(start(), n("door"));
  assert.doesNotThrow(() => persist(card, p, no));
  assert.equal(p.sceneId, "parcel");
});
test("no state pollution from invalid or oversized arbitrary data", () => {
  const p = start();
  for (const key of ["__proto__", "constructor", "prototype", "x".repeat(100)])
    assert.equal(run(p, { type: "data", key, value: "x" }), p);
  assert.equal(run(p, { type: "data", key: "hp", value: Infinity }), p);
});
test("reset clears the entire current run and preserves only permanent bookmark access", () => {
  const p = run(start(), n("door"), n("parcel"), {type:"mark",id:"tried"}, n("ring"),
    {type:"data",key:"hp",value:17}, {type:"sound",value:false});
  assert.equal(p.completed,true);
  for(const type of ["replay","reset"]) {
    const reset = run(p,{type});
    assert.deepEqual(reset,{...fresh(card),bookmarksUnlocked:true});
    assert.equal(run(reset,{type:"go",id:"end"}),reset);
  }
  assert.deepEqual(run(start(),{type:"reset"}),fresh(card));
  const legacy={...p};delete legacy.bookmarksUnlocked;
  const restored=unpack(card,JSON.stringify({v:1,cardId:card.id,progress:legacy}));
  assert.equal(restored.bookmarksUnlocked,true);
  const reset=run(restored,{type:"reset"});
  assert.deepEqual(unpack(card,JSON.stringify({v:1,cardId:card.id,progress:reset})),reset);
});
import { isCarryover } from "../src/engine/gesture-fence.ts";
test("spatial double tap cannot activate newly exposed page or unsealed letter, but HP and deliberate touches work", () => {
  const last = { at: 100, x: 80, y: 500, view: "pact" };
  assert.equal(isCarryover(last, { ...last, at: 190, view: "parcel-i" }), true);
  assert.equal(
    isCarryover(last, { ...last, at: 190, view: "letter|open" }),
    true,
  );
  assert.equal(isCarryover(last, { ...last, at: 190 }), false);
  assert.equal(
    isCarryover(last, { ...last, at: 580, view: "parcel-i" }),
    false,
  );
  assert.equal(
    isCarryover(last, { ...last, at: 250, y: 200, view: "parcel-i" }),
    false,
  );
});
import { createSession } from "../src/engine/session.ts";
test("stale tab cannot overwrite newly confirmed gift even before storage event delivery; external reset is respected", () => {
  const mem = new Map();
  let writes = 0;
  const api = () => ({
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => {
      writes++;
      mem.set(k, v);
    },
  });
  const a = createSession(card, api),
    b = createSession(card, api);
  b.apply((p) => run(p, n("door"), n("parcel")));
  a.apply((p) => run(p, n("door")));
  assert.equal(a.snapshot().sceneId, "ring");
  assert.deepEqual(a.snapshot().gifts, ["one"]);
  assert.equal(writes, 1);
  b.apply((p) => run(p, { type: "reset" }));
  a.sync();
  assert.equal(a.snapshot().sceneId, "door");
  assert.deepEqual(a.snapshot().gifts, []);
  assert.equal(writes, 2);
  a.sync();
  b.sync();
  assert.equal(writes, 2);
});
test("session still runs in memory with denied storage or quota failures", () => {
  for (const getStore of [
    () => {
      throw Error("denied");
    },
    () => ({
      getItem: () => null,
      setItem: () => {
        throw Error("quota");
      },
    }),
  ]) {
    const a = createSession(card, getStore);
    a.apply((p) => run(p, n("door")));
    a.sync();
    a.apply((p) => run(p, n("parcel")));
    assert.equal(a.snapshot().sceneId, "ring");
  }
});

test("legacy narrative leaf positions are ignored; Back only moves one logical scene and rejects stale actions", () => {
  const p = run(start(), n("door"), n("parcel"));
  const restored = unpack(card, JSON.stringify({v:1, cardId:card.id, progress:{...p,data:{"page:ring":1,"page:parcel":99,hp:17}}}));
  assert.deepEqual(restored.data,{hp:17});
  assert.deepEqual(restored.gifts,["one"]);
  assert.equal(restored.sceneId,"ring");
  assert.equal(run(restored,{type:"back",from:"door"}),restored);
  const back=run(restored,{type:"back",from:"ring"});
  assert.equal(back.sceneId,"parcel");
  assert.equal(run(back,{type:"back",from:"ring"}),back);
  assert.equal(run(back,{type:"data",key:"page:parcel",value:2}),back);
  assert.equal(run(back,n("parcel")).sceneId,"ring");
  assert.equal(run(restored,n("ring")),restored);
  assert.equal(run(restored,{type:"mark",id:"tried"},n("ring")).completed,true);
});
test("sound is enabled by default, stored mute survives reload; full reset restores default", () => {
  const mem = new Map();
  const api = () => ({ getItem: (key) => mem.get(key) ?? null, setItem: (key,value) => mem.set(key,value) });
  assert.equal(readProgress(card,api).sound,true);
  const muted=run(start(),{type:"sound",value:false});
  persist(card,muted,api);
  assert.equal(readProgress(card,api).sound,false);
  assert.equal(run(muted,{type:"reset"}).sound,true);
});