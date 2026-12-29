// Independent Playwright E2E for the dedicated dice entry. No personal browser profile.
// QA_URL=http://127.0.0.1:PORT/subpath/dice/ QA_ENGINE=chromium|webkit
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
const browser = await client.launch(
  engine === "chromium" && existsSync(exe) ? { executablePath: exe } : {},
);
const url = process.env.QA_URL || "http://127.0.0.1:5173/dice/";
const out = join(root, ".qa", "dice", process.env.QA_RUN || "browser", engine);
await mkdir(out, { recursive: true });
const key = "tavern-dice:v1",
  sizes = [
    [370, 667],
    [375, 812],
    [390, 844],
    [393, 852],
    [402, 874],
    [430, 932],
    [440, 956],
  ];
const kinds = ["d4", "d6", "d8", "d10", "percent", "d12", "d20"];
const bounds = { d4: 4, d6: 6, d8: 8, d10: 10, percent: 90, d12: 12, d20: 20 };
const labelFace = (f) =>
  f.kind === "percent" && f.face === 0 ? "00" : String(f.face);
const report = {
  engine,
  version: browser.version(),
  url,
  checks: [],
  frames: [],
  rolls: 0,
  errors: [],
  warnings: [],
  external: [],
  shots: [],
  ok: false,
};
const viewport = { width: 390, height: 844 };
const knownOrigin = new URL(url).origin;
function contextEvents(p) {
  p.on("pageerror", (e) => report.errors.push(String(e)));
  p.on("console", (m) => {
    if (m.type() === "error") report.errors.push(m.text());
    if (m.type() === "warning") report.warnings.push(m.text());
  });
  p.on("request", (r) => {
    if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== knownOrigin)
      report.external.push(r.url());
  });
  p.on("response", (r) => {
    if (r.status() >= 400) report.errors.push(r.status() + ": " + r.url());
  });
  p.on("requestfailed", (r) => {
    if (
      r.failure()?.errorText !== "net::ERR_ABORTED" &&
      !r.failure()?.errorText?.includes("cancelled")
    )
      report.errors.push("FAILED " + r.url() + " " + r.failure()?.errorText);
  });
}
const ctx = async (motion = "reduce") => {
  const c = await browser.newContext({
    viewport,
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
    reducedMotion: motion,
  });
  // Scope deterministic test vectors to anonymous page; ordinary rolls delegate to untouched native Web Crypto.
  await c.addInitScript(() => {
    window.__qaWords = [];
    window.__qaWordCalls = 0;
    window.__qaAudioCtx = 0;
    const orig = crypto.getRandomValues.bind(crypto);
    Object.defineProperty(crypto, "getRandomValues", {
      configurable: true,
      value: (a) => {
        if (a instanceof Uint32Array && a.length === 1) {
          window.__qaWordCalls++;
          if (window.__qaWords.length) {
            a[0] = window.__qaWords.shift();
            return a;
          }
        }
        return orig(a);
      },
    });
    const Native = window.AudioContext || window.webkitAudioContext;
    if (Native) {
      const Wrapped = class extends Native {
        constructor(...a) {
          super(...a);
          window.__qaAudioCtx++;
        }
      };
      if (window.AudioContext) window.AudioContext = Wrapped;
      else window.webkitAudioContext = Wrapped;
    }
  });
  const p = await c.newPage();
  p.setDefaultTimeout(7500);
  contextEvents(p);
  return { c, p };
};
const table = (p) => p.locator(".dice-table");
const tile = (p, k) =>
  p.locator('.dice-inventory button[data-kind="' + k + '"]');
const panel = (p) => p.getByRole("dialog");
const getState = (p) =>
  p.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), key);
const count = async (p) => (await getState(p))?.rollsCompleted || 0;
const settle = (p) =>
  p.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((r) =>
      requestAnimationFrame(() => requestAnimationFrame(r)),
    );
  });
const saveShot = async (p, id) => {
  await settle(p);
  await p.screenshot({ path: join(out, id + ".png") });
  report.shots.push(id + ".png");
};
const queue = (p, w) =>
  p.evaluate((w) => {
    window.__qaWords = [...w];
  }, w);
async function inspect(p, name) {
  await settle(p);
  const m = await p.evaluate(() => {
    const screen = document.querySelector(".dice-page"),
      activeDialog = document.querySelector("dialog[open]"),
      area = activeDialog || screen;
    const h = visualViewport.height,
      w = visualViewport.width,
      errors = [];
    const inner = area.querySelector(".dice-panel-scroll,.dice-install-body");
    function visible(e) {
      const r = e.getBoundingClientRect(),
        s = getComputedStyle(e);
      return (
        r.width > 0 &&
        r.height > 0 &&
        s.visibility !== "hidden" &&
        s.display !== "none"
      );
    }
    const els = [
      ...area.querySelectorAll("h1,h2,h3,button,output,a,input"),
    ].filter(visible);
    for (const e of els) {
      const r = e.getBoundingClientRect();
      const s = e.closest(".dice-panel-scroll,.dice-install-body");
      if (
        r.left < -1 ||
        r.right > w + 1 ||
        (!s && (r.top < -1 || r.bottom > h + 1))
      )
        errors.push({
          label:
            e.textContent?.trim().slice(0, 30) || e.getAttribute("aria-label"),
          rect: [r.left, r.top, r.right, r.bottom],
        });
      if (e.matches("button") && !s && !e.disabled) {
        const t = document.elementFromPoint(
          r.left + r.width / 2,
          r.top + r.height / 2,
        );
        if (!t || !e.contains(t))
          errors.push({
            label: e.getAttribute("aria-label") || e.textContent?.slice(0, 20),
            obstructed: t?.className || t?.tagName,
          });
      }
    }
    scrollTo(0, 10000);
    const old = inner?.scrollTop || 0;
    if (inner) inner.scrollTop = 9999;
    const textScroll = inner?.scrollTop || 0;
    if (inner) inner.scrollTop = old;
    return {
      w,
      h,
      screenH: screen.getBoundingClientRect().height,
      docH: document.scrollingElement.scrollHeight,
      docW: document.scrollingElement.scrollWidth,
      scrollY: scrollY,
      textScroll,
      errors,
    };
  });
  report.frames.push({ name, ...m });
  if (
    m.scrollY !== 0 ||
    m.docH > m.h + 1 ||
    m.docW > m.w + 1 ||
    Math.abs(m.screenH - m.h) > 1 ||
    m.errors.length
  ) {
    await saveShot(p, name + "-FAIL");
    assert.fail(name + " " + JSON.stringify(m).slice(0, 4000));
  }
}
async function observedResult(p, expectedBefore, expectedMode) {
  await p.waitForFunction(
    ({ key, n }) =>
      (JSON.parse(localStorage.getItem(key) || "null")?.rollsCompleted || 0) >
      n,
    { key, n: expectedBefore },
  );
  await p.locator(".dice-total").waitFor();
  const s = await getState(p);
  assert.equal(
    s.rollsCompleted,
    expectedBefore + 1,
    "exactly one completed roll",
  );
  const r = s.history[0];
  assert.equal(r.spec.mode, expectedMode);
  assert.equal(
    Number((await p.locator(".dice-total").innerText()).replace("−", "-")),
    r.total,
  );
  for (const f of r.faces) {
    assert.ok(
      Number.isInteger(f.face) &&
        f.face >= (f.kind === "d10" || f.kind === "percent" ? 0 : 1) &&
        f.face <= (f.kind === "d10" ? 9 : bounds[f.kind]),
    );
    if (f.kind === "percent") assert.equal(f.face % 10, 0);
  }
  const onStage = await p
    .locator(".dice-stage .tv-roll-stage .tv-die")
    .evaluateAll((els) =>
      els.map((e) => {
        const c = e.querySelector("canvas"),
          ctx = c?.getContext("2d");
        const rgba =
          ctx && c.width && c.height
            ? ctx.getImageData(0, 0, c.width, c.height).data
            : null;
        let ink = 0;
        if (rgba) for (let i = 3; i < rgba.length; i += 4) if (rgba[i]) ink++;
        return {
          kind: e.dataset.kind,
          face: e.dataset.face,
          ink,
          fallback: e.dataset.fallback,
        };
      }),
    );
  assert.deepEqual(
    onStage.map(({ kind, face }) => ({ kind, face })),
    r.faces
      .slice(0, onStage.length)
      .map((f) => ({ kind: f.kind, face: labelFace(f) })),
  );
  assert.ok(onStage.length >= Math.min(6, r.faces.length));
  assert.ok(
    onStage.every((x) => x.ink > 10 || x.fallback === "true"),
    "each visible face must actually have pixels",
  );
  report.rolls++;
  return r;
}
async function use(p, button, mode, words) {
  const before = await count(p);
  if (words) await queue(p, words);
  else await queue(p, []);
  await button.tap();
  const r = await observedResult(p, before, mode);
  if (words)
    assert.equal(
      await p.evaluate(() => window.__qaWords.length),
      0,
      "the injected deterministic words should be consumed, not ignored",
    );
  return r;
}
async function open(p, kind, trigger) {
  await trigger.tap();
  const d = p.locator(".dice-panel--" + kind);
  await d.waitFor();
  return d;
}
async function close(d) {
  await d.getByRole("button", { name: "Закрыть", exact: true }).tap();
  await d.waitFor({ state: "hidden" });
}
async function run() {
  const { c, p } = await ctx();
  try {
    await p.goto(url);
    await table(p).waitFor();
    assert.match(await p.title(), /Дайсы таверны/i);
    assert.equal(await p.locator(".dice-claim").count(), 0);
    assert.equal(
      await p.getByRole("button", { name: "Вернуться к приключению" }).count(),
      0,
    );
    assert.equal(await p.evaluate(() => window.__qaAudioCtx), 0);
    const audio = (await p.locator(".dice-topbar button[aria-pressed]").count())
      ? p.locator(".dice-topbar button[aria-pressed]").first()
      : p.getByRole("button", { name: "Звук недоступен" });
    if (await audio.isEnabled()) {
      assert.equal(await audio.getAttribute("aria-pressed"), "true");
      await audio.tap();
      assert.equal((await getState(p)).settings.sound, false);
      await p.reload();
      await table(p).waitFor();
      assert.equal(
        await p
          .locator(".dice-topbar button[aria-pressed]")
          .first()
          .getAttribute("aria-pressed"),
        "false",
      );
      await p.locator(".dice-topbar button[aria-pressed]").first().tap();
      assert.equal((await getState(p)).settings.sound, true);
      await p.reload();
      await table(p).waitFor();
      assert.equal(
        await p
          .locator(".dice-topbar button[aria-pressed]")
          .first()
          .getAttribute("aria-pressed"),
        "true",
      );
      assert.equal(await p.evaluate(() => window.__qaAudioCtx), 0);
      await p.locator(".dice-topbar button[aria-pressed]").first().tap();
      report.checks.push(
        "sound default on, no context on load, false/true each survives refresh",
      );
    } else
      report.checks.push(
        "unavailable Web Audio disables sound button honestly",
      );
    await saveShot(p, "initial-390");
    for (const k of kinds) {
      const r = await use(p, tile(p, k), "single");
      assert.equal(r.faces[0].kind, k);
      await saveShot(p, "single-" + k);
    }
    assert.equal((await getState(p)).claimed, false);
    report.checks.push(
      "7 ordinary random rolls, direct URL without claim, face values and painted canvases match data",
    );
    let r = await use(p, tile(p, "d10"), "single", [0]);
    assert.equal(r.faces[0].face, 0);
    assert.equal(r.total, 10);
    r = await use(
      p,
      p.locator(".dice-mode-bar button").nth(0),
      "percentile",
      [0, 0],
    );
    assert.equal(r.total, 100);
    assert.deepEqual(
      r.faces.map((f) => f.face),
      [0, 0],
    );
    await saveShot(p, "d100-100");
    r = await use(
      p,
      p.locator(".dice-mode-bar button").nth(0),
      "percentile",
      [3, 7],
    );
    assert.equal(r.total, 37);
    report.checks.push(
      "D10 0→10 and D100 00+0→100, 30+7→37 (deterministic isolated browser vectors)",
    );
    let d = await open(p, "combo", p.locator(".dice-mode-bar button").nth(1));
    assert.equal(
      await d.locator(".dice-panel-footer .dice-primary").isDisabled(),
      true,
    );
    await d.locator("button[data-kind=d6]").tap();
    await d.locator("button[data-kind=d6]").tap();
    await d.locator("button[data-kind=d4]").tap();
    for (let i = 0; i < 3; i++)
      await d.getByRole("button", { name: "Увеличить модификатор" }).tap();
    await inspect(p, "combo-390");
    await saveShot(p, "combo-panel");
    r = await use(
      p,
      d.locator(".dice-panel-footer .dice-primary"),
      "combo",
      [3, 4, 1],
    );
    assert.equal(r.total, 14);
    assert.equal(r.spec.modifier, 3);
    assert.equal(r.faces.length, 3);
    await saveShot(p, "combo-result");
    d = await open(p, "result", p.locator(".dice-total"));
    assert.equal(await d.locator(".dice-result-row").count(), 3);
    await close(d);
    d = await open(p, "d20", p.locator(".dice-mode-bar button").nth(2));
    await d.locator(".dice-radio-group button").nth(1).tap();
    for (let i = 0; i < 2; i++)
      await d.getByRole("button", { name: "Увеличить модификатор" }).tap();
    r = await use(
      p,
      d.locator(".dice-panel-footer .dice-primary"),
      "advantage",
      [7, 16],
    );
    assert.equal(r.total, 19);
    assert.deepEqual(
      r.faces.map((f) => f.selected),
      [false, true],
    );
    await saveShot(p, "advantage");
    d = await open(p, "d20", p.locator(".dice-mode-bar button").nth(2));
    await d.locator(".dice-radio-group button").nth(2).tap();
    for (let i = 0; i < 3; i++)
      await d.getByRole("button", { name: "Уменьшить модификатор" }).tap();
    r = await use(
      p,
      d.locator(".dice-panel-footer .dice-primary"),
      "disadvantage",
      [7, 16],
    );
    assert.equal(r.total, 7);
    assert.deepEqual(
      r.faces.map((f) => f.selected),
      [true, false],
    );
    await saveShot(p, "disadvantage");
    d = await open(p, "d20", p.locator(".dice-mode-bar button").nth(2));
    await d.locator(".dice-radio-group button").nth(0).tap();
    await d.getByRole("button", { name: "Увеличить модификатор" }).tap();
    r = await use(
      p,
      d.locator(".dice-panel-footer .dice-primary"),
      "single",
      [19],
    );
    assert.equal(r.total, 20);
    await saveShot(p, "natural20");
    r = await use(p, tile(p, "d20"), "single", [0]);
    assert.equal(r.total, 1);
    await saveShot(p, "natural1");
    report.checks.push(
      "combo with modifier; D20 advantage/disadvantage with modifier; natural 1/20",
    );
    // Native honest samples plus history cap: reduced-motion UI, not direct storage injection.
    const values = [];
    while ((await count(p)) < 55) {
      const res = await use(p, tile(p, "d20"), "single");
      values.push(res.total);
    }
    assert.ok(
      new Set(values).size > 1,
      "uncontrolled crypto rolls should not all be forced twenties",
    );
    const saved = await getState(p);
    assert.equal(saved.history.length, 50);
    assert.equal(new Set(saved.history.map((x) => x.id)).size, 50);
    await p.reload();
    await table(p).waitFor();
    assert.equal((await getState(p)).history.length, 50);
    d = await open(
      p,
      "history",
      p.getByRole("button", { name: "История бросков" }),
    );
    assert.equal(await d.locator(".dice-history li").count(), 50);
    await saveShot(p, "history-50");
    const repeating = saved.history[0].spec;
    r = await use(
      p,
      d.locator(".dice-history li button").first(),
      repeating.mode,
    );
    assert.deepEqual(r.spec, repeating);
    d = await open(
      p,
      "history",
      p.getByRole("button", { name: "История бросков" }),
    );
    await d.getByRole("button", { name: "Очистить историю" }).tap();
    await d.getByRole("button", { name: "Отмена" }).tap();
    assert.equal((await getState(p)).history.length, 50);
    await d.getByRole("button", { name: "Очистить историю" }).tap();
    await d.getByRole("button", { name: "Очистить", exact: true }).tap();
    assert.equal((await getState(p)).history.length, 0);
    await close(d);
    report.checks.push(
      "55 native UI rolls including >30 real entropy D20 samples, max 50 history, refresh/repeat, clear confirmation and cancel",
    );
    await p.locator(".dice-wordmark").tap();
    assert.equal(await p.locator(".dice-panel--note").count(), 0);
    if (engine === "chromium") {
      const sess = await c.newCDPSession(p),
        r = await p.locator(".dice-wordmark").boundingBox();
      await sess.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: r.x + r.width / 2, y: r.y + r.height / 2, id: 0 }],
      });
      await p.waitForTimeout(800);
      await sess.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await sess.detach();
    } else await p.locator(".dice-wordmark").click({ delay: 800 });
    d = p.locator(".dice-panel--note");
    await d.waitFor();
    assert.match(await d.innerText(), /2027/);
    await saveShot(p, "hidden-note");
    await close(d);
    report.checks.push("secret note opens after 800ms hold, not normal tap");
    for (const [w, h] of sizes) {
      await p.setViewportSize({ width: w, height: h });
      await settle(p);
      await inspect(p, w + "x" + h + "-table");
      if (w === 370 || w === 440) await saveShot(p, w + "x" + h + "-table");
      d = await open(p, "combo", p.locator(".dice-mode-bar button").nth(1));
      await inspect(p, w + "x" + h + "-combo");
      await close(d);
      d = await open(p, "settings", p.locator(".dice-footer button").first());
      await inspect(p, w + "x" + h + "-settings");
      await close(d);
      d = await open(p, "d20", p.locator(".dice-mode-bar button").nth(2));
      await inspect(p, w + "x" + h + "-d20");
      await close(d);
    }
    report.checks.push(
      "7 mobile viewport sizes, table and three modal modes fixed inside screen",
    );
    await p.locator(".dice-footer button").last().tap();
    d = p.locator(".dice-install");
    await d.waitFor();
    await inspect(p, "install-440");
    await saveShot(p, "install");
    await d.locator(".dice-install-x").tap();
    assert.deepEqual(report.external, []);
  } finally {
    await c.close();
  }
  // A genuine pair of same-coordinate taps while a normal-duration roll is active.
  const { c: normal, p: np } = await ctx("no-preference");
  try {
    await np.goto(url);
    await table(np).waitFor();
    const el = tile(np, "d20"),
      box = await el.boundingBox(),
      x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await np.touchscreen.tap(x, y);
    await np.waitForTimeout(70);
    await np.touchscreen.tap(x, y);
    await observedResult(np, 0, "single");
    await np.waitForTimeout(1400);
    assert.equal(await count(np), 1);
    const after = await np
      .locator(".dice-stage canvas")
      .evaluate((c) => c.toDataURL());
    await np.waitForTimeout(450);
    assert.equal(
      await np.locator(".dice-stage canvas").evaluate((c) => c.toDataURL()),
      after,
    );
    await saveShot(np, "normal-roll");
    report.checks.push(
      "real 70ms double tap yields one completed roll; settled canvas unchanged across idle interval",
    );
  } finally {
    await normal.close();
  }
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
  await browser.close();
  await writeFile(join(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify({
      ok: report.ok,
      engine,
      version: report.version,
      rolls: report.rolls,
      frames: report.frames.length,
      checks: report.checks,
      errors: report.errors,
      warnings: report.warnings,
      failure: report.failure,
      shots: report.shots.length,
    }),
  );
}
