// Targeted acceptance for the first screen. Same local QA_URL and QA_ENGINE as browser-qa.mjs.
// Uses a fresh anonymous browser and, only where supported, protocol-driven touch input.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const dir = join(root, ".qa", "qa"),
  localBrowsers = join(dir, "browsers");
if (!process.env.PLAYWRIGHT_BROWSERS_PATH && existsSync(localBrowsers))
  process.env.PLAYWRIGHT_BROWSERS_PATH = localBrowsers;
const { chromium, webkit } = await import("playwright");
const engine = process.env.QA_ENGINE || "chromium",
  chromiumMode = engine === "chromium";
const url = process.env.QA_URL || "http://127.0.0.1:5173/cards/winter-tavern/";
const chrome =
  process.env.QA_CHROME ||
  join(
    process.env.ProgramFiles || "",
    "Google",
    "Chrome",
    "Application",
    "chrome.exe",
  );
const browser = await (chromiumMode ? chromium : webkit).launch(
  chromiumMode && existsSync(chrome) ? { executablePath: chrome } : {},
);
const out = join(dir, "runs", process.env.QA_RUN || "cover");
await mkdir(out, { recursive: true });
const sizes = [
  [370, 667],
  [375, 667],
  [375, 812],
  [390, 844],
  [393, 852],
  [402, 874],
  [414, 896],
  [430, 932],
  [440, 956],
];
const geometry = [],
  errors = [],
  report = { engine, version: browser.version(), geometry, errors };
try {
  const c = await browser.newContext({
    viewport: { width: 370, height: 667 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
  });
  // Observe energy delivered to the real destination; no generated audio, gain change or audio recording.
  await c.addInitScript(() => {
    window.__coverAudio = { contexts: 0, levels: [] };
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const orig = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (...args) {
      if (
        args[0] === this.context.destination &&
        !window.__coverAudio.levels.some((x) => x.ctx === this.context)
      ) {
        const analyser = this.context.createAnalyser();
        analyser.fftSize = 1024;
        orig.call(this, analyser);
        window.__coverAudio.levels.push({ ctx: this.context, analyser });
      }
      return orig.apply(this, args);
    };
    const AC = new Proxy(C, {
      construct(target, args) {
        window.__coverAudio.contexts++;
        return Reflect.construct(target, args);
      },
    });
    if (window.AudioContext) window.AudioContext = AC;
    else window.webkitAudioContext = AC;
  });
  const p = await c.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + ": " + r.url());
  });
  await p.goto(url);
  const scene = p.locator('[data-scene="threshold"]');
  await scene.waitFor();
  await p.evaluate(() => document.fonts.ready);
  for (const [w, h] of sizes) {
    await p.setViewportSize({ width: w, height: h });
    await p.evaluate(
      () =>
        new Promise((res) =>
          requestAnimationFrame(() => requestAnimationFrame(res)),
        ),
    );
    const g = await p.evaluate(() => {
      const e = document.querySelector('[data-scene="threshold"]'),
        b = e.querySelector(".scene-actions button"),
        title = e.querySelector("h1,h2"),
        sound = document.querySelector(".shell-tool--sound");
      const elRect = e.getBoundingClientRect(),
        br = b.getBoundingClientRect(),
        sr = sound.getBoundingClientRect();
      scrollTo(0, 10000);
      return {
        vh: Math.round(visualViewport.height),
        height: Math.round(elRect.height),
        docHeight: document.scrollingElement.scrollHeight,
        scrollY: Math.round(scrollY),
        ctaTop: Math.round(br.top),
        ctaBottom: Math.round(br.bottom),
        ctaWidth: Math.round(br.width),
        ctaHeight: Math.round(br.height),
        buttonHit: b.contains(
          document.elementFromPoint(br.x + br.width / 2, br.y + br.height / 2),
        ),
        soundHit: sound.contains(
          document.elementFromPoint(sr.x + sr.width / 2, sr.y + sr.height / 2),
        ),
        touch: getComputedStyle(e.querySelector(".story-scroll") || e)
          .touchAction,
        select:
          getComputedStyle(title).userSelect ||
          getComputedStyle(title).webkitUserSelect,
        rootSelect:
          getComputedStyle(document.documentElement).userSelect ||
          getComputedStyle(document.documentElement).webkitUserSelect,
      };
    });
    geometry.push({ w, h, ...g });
    assert.ok(
      Math.abs(g.height - g.vh) <= 1 && Math.abs(g.docHeight - g.vh) <= 1,
      JSON.stringify(g),
    );
    assert.equal(g.scrollY, 0);
    assert.ok(
      g.ctaTop >= 0 &&
        g.ctaBottom <= g.vh &&
        g.ctaHeight >= 44 &&
        g.buttonHit &&
        g.soundHit,
    );
    assert.equal(g.touch, "none");
    assert.ok(
      g.select === "none" || (g.select === "auto" && g.rootSelect === "none"),
    );
    if (w === 370 || w === 440)
      await p.screenshot({ path: join(out, engine + "-" + w + ".png") });
  }
  await p.setViewportSize({ width: 370, height: 667 });
  const titleForSelection = p.locator(".scene-title");
  await titleForSelection.dblclick();
  assert.equal(
    await p.evaluate(() => String(getSelection())),
    "",
    "ordinary title text should not be selected by double clicking",
  );
  const meta = await p.locator("meta[name=viewport]").getAttribute("content");
  assert.match(meta, /user-scalable=no/);
  if (chromiumMode) {
    const dp = await c.newCDPSession(p);
    const t = (type, pts) =>
      dp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: pts.map(([x, y], id) => ({ x, y, id })),
      });
    await t("touchStart", [[185, 530]]);
    for (let i = 1; i <= 5; i++) {
      await t("touchMove", [[185, 530 - i * 60]]);
      await p.waitForTimeout(20);
    }
    await t("touchEnd", []);
    assert.equal(await p.evaluate(() => scrollY), 0);
    const initial = await p.evaluate(() => visualViewport.scale);
    await t("touchStart", [
      [135, 180],
      [205, 180],
    ]);
    for (let i = 1; i <= 5; i++) {
      await t("touchMove", [
        [135 - i * 15, 180],
        [205 + i * 15, 180],
      ]);
      await p.waitForTimeout(16);
    }
    await t("touchEnd", []);
    await p.waitForTimeout(150);
    assert.equal(await p.evaluate(() => visualViewport.scale), initial);
    report.multiTouch = "ordinary two-point pinch did not zoom";
    const title = p.locator('[data-scene="threshold"] .scene-title');
    const b = await title.boundingBox();
    await t("touchStart", [[b.x + 16, b.y + 12]]);
    await p.waitForTimeout(750);
    await t("touchEnd", []);
    assert.equal(await p.evaluate(() => String(getSelection())), "");
  }
  assert.equal(await p.evaluate(() => window.__coverAudio.contexts), 0);
  const sound = p.locator(".shell-tool--sound");
  if (await sound.isEnabled()) {
    if ((await sound.getAttribute("aria-pressed")) === "true") {
      await sound.tap();
      await p.waitForTimeout(500);
    }
    await sound.tap();
    let level = 0;
    const start = Date.now();
    while (Date.now() - start < 4500 && level < 0.00005) {
      level = await p.evaluate(() =>
        Math.max(
          0,
          ...window.__coverAudio.levels.map(({ analyser }) => {
            const a = new Float32Array(analyser.fftSize);
            analyser.getFloatTimeDomainData(a);
            return Math.max(...a.map(Math.abs));
          }),
        ),
      );
      await p.waitForTimeout(60);
    }
    assert.ok(level > 0.00005, "post-gesture cover audio showed no signal");
    assert.equal(await scene.isVisible(), true);
    report.audioPeak = level;
  } else report.audio = "disabled on this engine without Web Audio";
  await scene.locator(".scene-actions button").first().tap();
  await p.locator('[data-scene="guest"]').waitFor();
  assert.equal(await p.locator("html.card-lock").count(), 1);
  await p.locator(".shell-tool--back").tap();
  await scene.waitFor();
  assert.equal(await p.locator("html.card-lock").count(), 1);
  // A legitimately unlocked ring-story local snapshot, scoped to this ephemeral context.
  await p.evaluate(() =>
    localStorage.setItem(
      "greeting-cards:version-1:winter-tavern",
      JSON.stringify({
        v: 1,
        cardId: "winter-tavern",
        progress: {
          sceneId: "ring-story",
          furthestId: "ring-story",
          gifts: ["ring"],
          flags: ["letter-open", "levitated"],
          data: {},
          completed: false,
          sound: false,
        },
      }),
    ),
  );
  await p.reload();
  await p.getByRole("button", { name: "Продолжить", exact: true }).tap();
  await p.locator('[data-scene="ring-story"]').waitFor();
  await p.evaluate(() => scrollTo(0, 2000));
  assert.equal(
    await p.evaluate(() => scrollY),
    0,
    "long story must not scroll",
  );
  const guideButton = p.getByRole("button", { name: "Узнать секрет фокуса" });
  for (let n = 0; !(await guideButton.count()) && n < 20; n++) {
    await p.locator(".scene-actions button").first().tap();
    await p.waitForTimeout(500);
  }
  await guideButton.tap();
  const dialog = p.getByRole("dialog");
  await dialog.waitFor();
  const gap = await dialog.locator(".story-notebook-leaf").evaluate((e) => {
    e.scrollTop = 5000;
    return e.scrollTop;
  });
  assert.ok(gap > 0, "instruction text should scroll inside fixed modal");
  await dialog.locator(".story-guide-close").tap();
  assert.equal(await dialog.count(), 0);
  report.longSceneAndGuide =
    "outer frames remain fixed; guide text scrolls; complete coverage in browser-fixed-layout-qa.mjs";
  assert.deepEqual(errors, []);
  report.ok = true;
} catch (e) {
  report.ok = false;
  report.error = String(e);
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close();
  await writeFile(
    join(out, engine + "-cover.json"),
    JSON.stringify(report, null, 2),
  );
  console.log(
    JSON.stringify({
      ok: report.ok,
      engine,
      cases: geometry.length,
      audio: report.audioPeak || report.audio,
      geometry: geometry.map((x) => [x.w, x.h, x.ctaBottom]),
      error: report.error,
    }),
  );
}
