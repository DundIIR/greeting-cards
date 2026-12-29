// Card/dice boundary acceptance on direct static subpath, fresh anonymous browser contexts.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const localBrowsers = join(root, ".qa", "qa", "browsers");
if (!process.env.PLAYWRIGHT_BROWSERS_PATH && existsSync(localBrowsers))
  process.env.PLAYWRIGHT_BROWSERS_PATH = localBrowsers;
const { chromium, webkit } = await import("playwright");
const engine = process.env.QA_ENGINE || "chromium";
const client = engine === "webkit" ? webkit : chromium;
const exe =
  process.env.QA_CHROME ||
  join(
    process.env.ProgramFiles || "",
    "Google",
    "Chrome",
    "Application",
    "chrome.exe",
  );
const b = await client.launch(
  engine === "chromium" && existsSync(exe) ? { executablePath: exe } : {},
);
const diceURL = process.env.QA_URL || "http://127.0.0.1:5173/dice/";
const cardURL = new URL("../cards/winter-tavern/", diceURL).href;
const out = join(
  root,
  ".qa",
  "dice",
  process.env.QA_RUN || "integration",
  engine,
);
await mkdir(out, { recursive: true });
const cardKey = "greeting-cards:version-1:winter-tavern",
  diceKey = "tavern-dice:v1";
const sizes = [
  [370, 667],
  [375, 812],
  [390, 844],
  [393, 852],
  [402, 874],
  [430, 932],
  [440, 956],
];
const report = {
  engine,
  version: b.version(),
  diceURL,
  cardURL,
  checks: [],
  frames: [],
  errors: [],
  external: [],
  shots: [],
  ok: false,
};
const state = (p, k) =>
  p.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), k);
const scene = (p, id) => p.locator('[data-scene="' + id + '"]').waitFor();
const tap = async (p, id) => {
  await p.waitForTimeout(500);
  await p
    .locator('[data-scene="' + id + '"] .scene-actions button')
    .first()
    .tap();
};
const snap = async (p, id) => {
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: join(out, id + ".png") });
  report.shots.push(id + ".png");
};
const ctx = async () => {
  const context = await b.newContext({
    viewport: { width: 370, height: 667 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  const observe = (p) => {
  p.setDefaultTimeout(7500);
  p.on("pageerror", (e) => report.errors.push(String(e)));
  p.on("console", (m) => {
    if (m.type() === "error") report.errors.push(m.text());
  });
  p.on("response", (r) => {
    if (r.status() >= 400) report.errors.push(r.status() + ": " + r.url());
  });
  p.on("request", (r) => {
    if (
      /^https?:/.test(r.url()) &&
      new URL(r.url()).origin !== new URL(cardURL).origin
    )
      report.external.push(r.url());
  });
  };
  context.on("page", observe);
  const p = await context.newPage();
  return { context, p };
};
function seed(sceneId = "die", sound = false, rolled = false) {
  return {
    v: 1,
    cardId: "winter-tavern",
    progress: {
      sceneId,
      furthestId: sceneId,
      gifts:
        sceneId === "keepsakes"
          ? ["ring", "vitality", "deck"]
          : ["ring", "vitality"],
      flags: ["letter-open", "levitated", ...(rolled ? ["rolled"] : [])],
      data: { hp: 20 },
      completed: sceneId === "keepsakes",
      sound,
    },
  };
}
async function resume(p) {
  const btn = p.getByRole("button", { name: "Продолжить", exact: true });
  await btn.waitFor();
  await btn.tap();
  await p.waitForTimeout(500);
}
async function claimFrame(p, label) {
  await p.evaluate(() => document.fonts.ready);
  await p.evaluate(
    () =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
  const m = await p.evaluate(() => {
    const e = document.querySelector(".dice-claim"),
      h = visualViewport.height,
      w = visualViewport.width,
      errors = [];
    for (const node of e.querySelectorAll("h1,p,dd,dt,button")) {
      const r = node.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.left < -1 || r.right > w + 1 || r.top < -1 || r.bottom > h + 1)
        errors.push([node.textContent?.trim().slice(0, 30), r.toJSON()]);
      if (node.matches("button")) {
        const t = document.elementFromPoint(
          r.x + r.width / 2,
          r.y + r.height / 2,
        );
        if (!t || !node.contains(t))
          errors.push([node.textContent, "obstructed", t?.className]);
      }
    }
    scrollTo(0, 9999);
    return {
      h,
      w,
      height: e.getBoundingClientRect().height,
      docH: document.scrollingElement.scrollHeight,
      scrollY: scrollY,
      errors,
    };
  });
  report.frames.push({ label, ...m });
  if (
    m.scrollY !== 0 ||
    Math.abs(m.height - m.h) > 1 ||
    m.docH > m.h + 1 ||
    m.errors.length
  ) {
    await snap(p, label + "-FAIL");
    assert.fail(label + " " + JSON.stringify(m).slice(0, 4000));
  }
}
async function run() {
  const { context, p: original } = await ctx();
  let p = original;
  try {
    const reqs = [];
    p.on("request", (r) => reqs.push(r.url()));
    await p.goto(cardURL);
    await scene(p, "threshold");
    assert.ok(
      !reqs.some((u) => /\/assets\/dice-[^.]+\.(js|css)$/.test(u)),
      "card must not load dice chunk",
    );
    assert.ok(!(await state(p, diceKey)));
    await p.evaluate(
      ({ key, value }) => localStorage.setItem(key, JSON.stringify(value)),
      { key: cardKey, value: seed() },
    );
    await p.reload();
    await resume(p);
    await scene(p, "die");
    assert.equal(await p.locator(".gc-die button").count(), 0);
    const status = p.locator(".gc-die__result");
    await status.waitFor();
    assert.match(await status.innerText(), /двадцатка/i);
    await p.getByRole("button", { name: "Забрать набор дайсов" }).waitFor();
    await p.waitForTimeout(500);
    await snap(p, "card-forced20");
    const giftPage = context.waitForEvent("page");
    await p.getByRole("button", { name: "Забрать набор дайсов" }).tap();
    p = await giftPage;
    await p.locator(".dice-claim").waitFor();
    assert.equal(new URL(p.url()).search, "");
    assert.equal(await p.locator(".dice-return-button").count(), 1);
    assert.ok(!original.isClosed());
    assert.equal(original.url(), cardURL);
    await scene(original, "parcel-iii");
    await p.locator(".dice-claim").waitFor();
    const obtained = (await state(p, cardKey)).progress;
    assert.equal(obtained.sceneId, "parcel-iii");
    assert.equal(obtained.furthestId, "parcel-iii");
    assert.deepEqual(obtained.gifts, ["ring", "vitality"]);
    assert.equal(obtained.sound, false);
    assert.ok(!(await state(p, diceKey))?.claimed);
    for (const [w, h] of sizes) {
      await p.setViewportSize({ width: w, height: h });
      await claimFrame(p, "closed-" + w + "x" + h);
    }
    await p.setViewportSize({ width: 370, height: 667 });
    await snap(p, "claim-pouch");
    await p.locator(".dice-claim-action .dice-primary").tap();
    await p.getByText("Получен новый предмет!", { exact: true }).waitFor();
    await p
      .getByRole("heading", { name: "Набор дайсов Тайного Санты" })
      .waitFor();
    assert.match(await p.locator(".dice-claim-data").innerText(), /1\s*\/\s*1/);
    for (const [w, h] of sizes) {
      await p.setViewportSize({ width: w, height: h });
      await claimFrame(p, "opened-" + w + "x" + h);
    }
    await p.setViewportSize({ width: 370, height: 667 });
    await snap(p, "claim-open");
    await p.locator(".dice-claim-action .dice-primary").tap();
    await p.locator(".dice-table").waitFor();
    assert.equal((await state(p, diceKey)).claimed, true);
    assert.equal(await p.locator(".dice-claim").count(), 0);
    assert.deepEqual((await state(p, cardKey)).progress, obtained);
    await p.reload();
    await p.locator(".dice-table").waitFor();
    assert.equal(await p.locator(".dice-claim").count(), 0);
    for (let i = 1; i <= 3; i++) {
      await p.locator(".dice-inventory button[data-kind=d6]").tap();
      await p.waitForFunction(
        ({ key, i }) =>
          JSON.parse(localStorage.getItem(key))?.rollsCompleted === i,
        { key: diceKey, i },
      );
      if (i < 3)
        assert.equal(await p.locator("dialog.dice-install[open]").count(), 0);
    }
    await p.locator("dialog.dice-install[open]").waitFor();
    await snap(p, "install-after-three");
    await p.getByRole("button", { name: "Может быть, позже" }).tap();
    await p.reload();
    await p.locator(".dice-table").waitFor();
    assert.equal(await p.locator("dialog.dice-install[open]").count(), 0);
    const mute = p.getByRole("button", { name: "Выключить звук" });
    if (await mute.count()) {
      await mute.tap();
      assert.equal((await state(p, diceKey)).settings.sound, false);
    }
    assert.equal(await p.locator(".dice-return-button").count(), 0);
    // A reload cleared the return. Open the companion again from the tavern.
    await original.locator(".shell-tool--back").tap();
    await scene(original, "die");
    await original.getByRole("button", { name: "Забрать набор дайсов" }).waitFor();
    await original.waitForTimeout(500);
    const freshDice = context.waitForEvent("page");
    await original.getByRole("button", { name: "Забрать набор дайсов" }).tap();
    await p.close();
    p = await freshDice;
    await p.locator(".dice-return-button").waitFor();
    await p.getByRole("button", { name: "Вернуться к приключению" }).tap();
    await p.waitForURL(/winter-tavern\/\?resume=dice/);
    await resume(p);
    await scene(p, "parcel-iii");
    assert.equal(await p.locator(".shell-tool--bookmark").count(), 0);
    await snap(p, "card-parcel3-sealed");
    let s = (await state(p, cardKey)).progress;
    assert.deepEqual(s.gifts, ["ring", "vitality"]);
    assert.equal(s.sound, false);
    assert.equal(s.sceneId, "parcel-iii");
    const before = await state(p, diceKey);
    await tap(p, "parcel-iii");
    await scene(p, "deck");
    assert.deepEqual((await state(p, cardKey)).progress.gifts, [
      "ring",
      "vitality",
      "deck",
    ]);
    await tap(p, "deck");
    await scene(p, "edition");
    assert.match(
      await p.locator(".gc-art.gc-seal").getAttribute("aria-label"),
      /0?65\s+из\s+500/,
    );
    await tap(p, "edition");
    await scene(p, "deck-story");
    await tap(p, "deck-story");
    await scene(p, "riddle");
    await tap(p, "riddle");
    await scene(p, "globe");
    await p
      .locator(".scene-actions button")
      .first()
      .waitFor({ timeout: 15000 });
    await tap(p, "globe");
    await scene(p, "wishes");
    await tap(p, "wishes");
    await scene(p, "keepsakes");
    assert.equal((await state(p, cardKey)).progress.completed, true);
    // New native header bookmark control must be available only after completion.
    for (const [name, id] of [
      [/История колоды/i, "deck-story"],
      [/Посидеть у снежного шара/i, "globe"],
    ]) {
      await p.waitForTimeout(500);
      await p.getByRole("button", { name }).tap();
      await scene(p, id);
      const headerBookmark = p.locator(".shell-tool--bookmark");
      assert.equal(await headerBookmark.count(), 1);
      assert.equal(
        await p
          .locator(".scene-actions")
          .getByRole("button", { name: "К закладкам", exact: true })
          .count(),
        0,
      );
      if (id === "die")
        assert.equal(
          await p
            .locator(".scene-actions")
            .getByRole("button", {
              name: "Продолжить приключение",
              exact: true,
            })
            .count(),
          0,
        );
      if (id !== "die")
        assert.equal(await p.locator(".scene-actions button").count(), 0);
      await p.waitForTimeout(500);
      await headerBookmark.tap();
      await scene(p, "keepsakes");
    }
    await p.waitForTimeout(500);
    const completedCard = p;
    const archiveDice = context.waitForEvent("page");
    await completedCard.getByRole("button", { name: "Мой набор дайсов" }).tap();
    p = await archiveDice;
    assert.ok(!completedCard.isClosed());
    await scene(completedCard, "keepsakes");
    await p.locator(".dice-table").waitFor();
    assert.equal(await p.locator(".dice-claim").count(), 0);
    assert.deepEqual(await state(p, diceKey), before);
    await p.getByRole("button", { name: "Вернуться к приключению" }).tap();
    await resume(p);
    await scene(p, "keepsakes");
    report.checks.push(
      "automatic forced D20, new dice tab leaves original card alive; optional claim once across reload; first offer after third roll; dismiss persists; checkpoint at sealed parcel III, dice state isolated; 65 and final bookmark",
    );
  } finally {
    await context.close();
  }
  const { context: c, p: q } = await ctx();
  try {
    await q.goto(cardURL);
    await scene(q, "threshold");
    await q.evaluate(
      ({ key, value }) => localStorage.setItem(key, JSON.stringify(value)),
      { key: cardKey, value: seed("die", true, true) },
    );
    await q.reload();
    await resume(q);
    await scene(q, "die");
    await q
      .getByRole("button", { name: "Продолжить приключение", exact: true })
      .tap();
    await scene(q, "parcel-iii");
    assert.deepEqual((await state(q, cardKey)).progress.gifts, [
      "ring",
      "vitality",
    ]);
    assert.equal((await state(q, cardKey)).progress.sound, true);
    assert.equal(await state(q, diceKey), null);
    report.checks.push(
      "declining digital gift does not register collection or obstruct story",
    );
  } finally {
    await c.close();
  }
  assert.deepEqual(report.external, []);
  assert.deepEqual(report.errors, []);
  report.ok = true;
}
try {
  await run();
} catch (e) {
  report.failure = String(e);
  process.exitCode = 1;
  console.error(e);
} finally {
  await b.close();
  await writeFile(
    join(out, "integration.json"),
    JSON.stringify(report, null, 2),
  );
  console.log(
    JSON.stringify({
      ok: report.ok,
      engine,
      version: report.version,
      frames: report.frames.length,
      checks: report.checks,
      errors: report.errors,
      failure: report.failure,
      shots: report.shots.length,
    }),
  );
}
