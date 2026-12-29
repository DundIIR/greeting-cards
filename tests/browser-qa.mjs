// npm run qa:browser: exercises a running local card without reading any personal browser profile.
// QA_ENGINE=webkit selects Playwright WebKit (Windows port != physical iPhone Safari).
// QA_URL overrides the full card entry; QA_PROD=1 checks the static, unlisted production entry.
// Artifacts: .qa/qa/runs/<QA_RUN>/<engine>. QA_GRID=0 and QA_CAPTURE=0 are quick-mode options.
// To reproduce the deployed-subpath case locally: build with --base=/cards/ in a temporary
// <document-root>/cards directory, serve the parent via a static server without SPA fallback,
// then set QA_URL=http://127.0.0.1:<port>/greeting-cards/cards/winter-tavern/ and QA_PROD=1.
import { strict as assert } from "node:assert";
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const out = join(root, ".qa", "qa", "runs", process.env.QA_RUN || "local");
const browsersDir = join(root, ".qa", "qa", "browsers");
if (!process.env.PLAYWRIGHT_BROWSERS_PATH && existsSync(browsersDir))
  process.env.PLAYWRIGHT_BROWSERS_PATH = browsersDir;
const { chromium, webkit } = await import("playwright");
const origin = process.env.QA_URL || "http://127.0.0.1:5173/cards/winter-tavern/";
const client = process.env.QA_ENGINE || "chromium";
const capture = process.env.QA_CAPTURE !== "0";
const grid = process.env.QA_GRID !== "0";
const prod = process.env.QA_PROD === "1";
const shots = join(out, client);
await mkdir(shots, { recursive: true });
const chrome =
  process.env.QA_CHROME ||
  (process.env.ProgramFiles &&
    join(
      process.env.ProgramFiles,
      "Google",
      "Chrome",
      "Application",
      "chrome.exe",
    ));
const driver = client === "webkit" ? webkit : chromium;
const browser = await driver.launch(
  client !== "webkit" && chrome && existsSync(chrome)
    ? { executablePath: chrome }
    : {},
);
const viewports = [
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
const standard = { width: 390, height: 844 },
  checks = [],
  errors = [],
  warnings = [],
  external = new Set();
let frameChecks = 0,
  imageChecks = 0,
  shotN = 0;
const story = [
  "threshold",
  "guest",
  "letter",
  "pact",
  "parcel-i",
  "ring",
  "ring-story",
  "parcel-ii",
  "vitality",
  "die",
  "parcel-iii",
  "deck",
  "edition",
  "deck-story",
  "riddle",
  "globe",
  "unique",
  "wishes",
  "keepsakes",
];
const key = "greeting-cards:version-1:winter-tavern";
const ctx = async (init, reducedMotion = "no-preference") => {
  const context = await browser.newContext({
    viewport: standard,
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
    reducedMotion,
  });
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  page.setDefaultTimeout(4500);
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
    if (m.type() === "warning") warnings.push(m.text());
  });
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  page.on("request", (r) => {
    if (
      /^https?:/.test(r.url()) &&
      new URL(r.url()).origin !== new URL(origin).origin
    )
      external.add(r.url());
  });
  return { page, context };
};
const scene = (p, id) =>
  p.locator('[data-scene="' + id + '"]').waitFor({ state: "visible" });
const primary = (p) => p.locator(".scene-actions button").first();
const continueButton = (p, id) =>
  id === "die"
    ? p.getByRole("button", { name: "Продолжить приключение", exact: true })
    : primary(p);
const sceneId = (p) => p.locator("[data-scene]").getAttribute("data-scene");
const advanceStory = async (p, id, callback) => {
  for (let count = 0; (await sceneId(p)) === id; count++) {
    assert.ok(count < 28, id + " pagination or transition stalled");
    await p.waitForTimeout(500);
    await continueButton(p, id).tap();
    await p.waitForTimeout(520);
    if (callback && (await sceneId(p)) === id) await callback(count + 1);
  }
};
const snap = async (p, id) => {
  if (!capture) return;
  await p.evaluate(() => document.fonts.ready);
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.screenshot({
    path: join(shots, String(++shotN).padStart(2, "0") + "-" + id + ".png"),
    fullPage: true,
    timeout: 10000,
  });
};
const visual = async (p, id) => {
  await p.evaluate(() => document.fonts.ready);
  await p.waitForFunction(() => [...document.images].every((x) => x.complete), {
    timeout: 5000,
  });
  const dims = grid ? viewports : [[390, 844]];
  for (const [w, h] of dims) {
    await p.setViewportSize({ width: w, height: h });
    // Wait one real browser layout tick; every viewport must fit one page with no document scroll.
    const m = await p.evaluate(async () => {
      await new Promise((r) => requestAnimationFrame(r));
      const rect = (e) => {
        const r = e.getBoundingClientRect();
        return [r.left, r.right, r.top, r.bottom];
      };
      return {
        w: document.documentElement.clientWidth,
        scrollH: document.scrollingElement.scrollHeight,
        visibleH: visualViewport.height,
        sw: Math.max(
          document.documentElement.scrollWidth,
          document.body.scrollWidth,
        ),
        bad: [
          ...document.querySelectorAll(
            "h1,h2,.scene-reading p,.scene-reading button,button.shell-tool,.gc-hp__controls button,.gc-art__button",
          ),
        ]
          .filter(
            (e) =>
              e.getClientRects().length &&
              (rect(e)[0] < -1 ||
                rect(e)[1] > innerWidth + 1 ||
                (!e.closest(".story-scroll,.story-notebook-leaf") &&
                  (rect(e)[2] < -1 || rect(e)[3] > visualViewport.height + 1))),
          )
          .map((e) => [e.textContent?.slice(0, 35), rect(e)]),
        imgs: [...document.images]
          .filter((el) => el.offsetWidth > 0)
          .map((e) => [e.currentSrc, e.naturalWidth]),
      };
    });
    assert.ok(
      m.w === w && m.sw <= w + 1 && m.scrollH <= m.visibleH + 1,
      id + " overflow " + w + " " + JSON.stringify(m),
    );
    assert.deepEqual(m.bad, [], id + " clipped " + w);
    for (const [src, width] of m.imgs)
      assert.ok(width > 0, id + " missing " + src);
    frameChecks++;
    imageChecks += m.imgs.length;
  }
  await p.setViewportSize(standard);
  await p.evaluate(
    () =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
};
async function run() {
  const { context, page: p } = await ctx(() => {
    window.__qaAudioCtx = 0;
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
  await p.goto(origin);
  await scene(p, "threshold");
  assert.equal(await p.evaluate(() => window.__qaAudioCtx), 0);
  const sound = p.locator(".shell-tool--sound");
  if (
    (await sound.isEnabled()) &&
    (await sound.getAttribute("aria-pressed")) === "true"
  ) {
    await sound.tap();
    await p.waitForTimeout(500);
  }
  for (const [idx, id] of story.entries()) {
    await scene(p, id);
    if (process.env.QA_VERBOSE) console.log(client, id);
    const a11y = await p.locator("body").ariaSnapshot();
    const text = (await p.title()) + " " + a11y;
    const spoilers = [
      ...(idx <= 4 ? [/кольц[оауы]/i, /иллюзионист/i] : []),
      ...(idx <= 7 ? [/артефакт жизненных/i, /счётчик.*здоров/i] : []),
      ...(idx <= 10
        ? [/Good Pals/i, /\b\d{1,3}\s*\/\s*500\b/, /коллекционная колода/i]
        : []),
    ];
    for (const rx of spoilers) assert.ok(!rx.test(text), id + " leaks " + rx);
    await p.waitForTimeout(460); // Simulate reading; the explicit rapid-tap tests run separately.
    if (id === "letter") {
      await snap(p, "letter-sealed");
      await primary(p).click();
      await p.getByText("Привет!", { exact: true }).waitFor();
    }
    if (id === "parcel-i") {
      const save = await p.evaluate(
        (k) => JSON.parse(localStorage.getItem(k)).progress,
        key,
      );
      assert.deepEqual(save.gifts, []);
      await p.reload();

      await p.getByRole("button", { name: "Продолжить", exact: true }).click();
      await scene(p, id);
      assert.equal(await p.evaluate(() => window.__qaAudioCtx), 0);
      checks.push("resume at still-sealed first parcel");
    }
    if (id === "ring") {
      assert.equal(await primary(p).count(), 0);
      await p.getByRole("button", { name: /Не верю/ }).click();
      await primary(p).waitFor();
    }
    if (id === "ring-story") {
      const guide = p.getByRole("button", { name: "Узнать секрет фокуса" });
      for (let k = 0; !(await guide.count()) && k < 10; k++) {
        await visual(p, id + "-leaf-" + k);
        await snap(p, id + "-leaf-" + k);
        await p.waitForTimeout(500);
        await primary(p).tap();
        await p.waitForTimeout(500);
      }
      await p.getByRole("button", { name: "Узнать секрет фокуса" }).click();
      await p.getByRole("dialog").waitFor();
      await snap(p, "ring-guide");
      await p.getByRole("button", { name: /Закрыть инструкцию/ }).click();
      await scene(p, id);
      await p.waitForTimeout(460);
      checks.push("guide modal opens/closes without losing position");
    }
    if (id === "vitality") {
      await p.getByRole("button", { name: "Уменьшить здоровье" }).click();
      assert.match(await p.locator("output").innerText(), /19\s*\/\s*20/);
      await p.getByRole("button", { name: "Увеличить здоровье" }).click();
      assert.match(await p.locator("output").innerText(), /20\s*\/\s*20/);
    }
    if (id === "die") {
      assert.equal(await p.locator(".gc-die button").count(), 0);
      await p.locator(".gc-die__result").waitFor();
      assert.match(await p.locator(".gc-die__result").innerText(), /двадцатка/i);
      await primary(p).waitFor();
    }
    if (id === "globe") {
      await primary(p).waitFor({ timeout: 9500 });
      await p.getByRole("button", { name: /Взметнуть снег/ }).click();
    }
    if (id === "edition") {
      assert.match(
        await p.locator(".gc-art.gc-seal").getAttribute("aria-label"),
        /065\s+из\s+500/,
      );
      assert.match(
        (await p.locator(".gc-art.gc-seal").textContent()) || "",
        /065/,
      );
    }
    if (id === "unique") {
      await p.waitForFunction(() => {
        const n = document.querySelector(".gc-unique__number b");
        return n && Number(getComputedStyle(n).opacity) > 0.98;
      });
    }
    await visual(p, id);
    await snap(p, id);
    if (id === "keepsakes") break;
    await advanceStory(p, id, async (n) => {
      await visual(p, id + "-page-" + n);
      await snap(p, id + "-page-" + n);
    });
  }
  checks.push(
    "19-scene public path, hidden gift gates, check all visible images/viewport bounds",
    "ring levitates, HP +/- and D20/20 unlock, globe reveal",
  );
  let saved = await p.evaluate(
    (k) => JSON.parse(localStorage.getItem(k)).progress,
    key,
  );
  assert.equal(saved.completed, true);
  assert.deepEqual(saved.gifts, ["ring", "vitality", "deck"]);
  await p.getByRole("button", { name: /Ещё один бросок D20/i }).click();
  await scene(p, "die");
  await p.waitForTimeout(460);
  await p.getByRole("button", { name: "К закладкам", exact: true }).click();
  await scene(p, "keepsakes");
  await p.waitForTimeout(460);
  await p.getByRole("button", { name: "Пройти историю ещё раз" }).click();
  await scene(p, "threshold");
  await p.waitForTimeout(460);
  assert.equal(
    await p
      .getByRole("button", { name: "К закладкам", exact: true })
      .isVisible(),
    true,
  );
  checks.push("finished archive, replay and direct resume");
  const hasAudio = await p.evaluate(
    () =>
      typeof window.AudioContext === "function" ||
      typeof window.webkitAudioContext === "function",
  );
  if (hasAudio) {
    const sb = p.getByRole("button", { name: /Звук выключен/ });
    await sb.click();
    await p.waitForFunction(() => window.__qaAudioCtx === 1);
    await p.getByRole("button", { name: /Звук включён/ }).click();
    checks.push("opt-in sound, no audio context on load");
  } else {
    const sb = p.getByRole("button", { name: /звук/i });
    assert.ok(
      !(await sb.count()) ||
        (await sb.isDisabled()) ||
        (await sb.getAttribute("aria-disabled")) === "true",
      "no Web Audio: control must not claim sound can play",
    );
    checks.push(
      "no Web Audio support: controls correctly unavailable, full story still works",
    );
  }
  await context.close();
  for (const [label, init] of [
    [
      "blocked",
      () =>
        Object.defineProperty(window, "localStorage", {
          configurable: true,
          get() {
            throw new DOMException("storage denied", "SecurityError");
          },
        }),
    ],
    [
      "corrupt",
      () =>
        localStorage.setItem(
          "greeting-cards:version-1:winter-tavern",
          "<broken>",
        ),
    ],
  ]) {
    const { context, page } = await ctx(init, "reduce");
    await page.goto(origin + "?debug=0&scene=globe");
    await scene(page, "threshold");
    await primary(page).click();
    await scene(page, "guest");
    assert.equal(
      await page.evaluate(
        () => matchMedia("(prefers-reduced-motion: reduce)").matches,
      ),
      true,
    );
    if (label === "blocked") {
      for (const id of story.slice(1, -1)) {
        await scene(page, id);
        await page.waitForTimeout(500);
        if (id === "letter") {
          await primary(page).tap();
          await page.getByText("Привет!", { exact: true }).waitFor();
          await page.waitForTimeout(500);
        }
        if (id === "ring") {
          await page.getByRole("button", { name: /Не верю/ }).tap();
          await primary(page).waitFor();
          await page.waitForTimeout(500);
        }
        if (id === "die") {
          assert.equal(await page.locator(".gc-die button").count(), 0);
          await primary(page).waitFor();
          await page.waitForTimeout(500);
        }
        if (id === "globe") await primary(page).waitFor();
        await advanceStory(page, id);
      }
      await scene(page, "keepsakes");
      checks.push(
        "entire journey in reduced motion with blocked localStorage and muted audio",
      );
    }
    await context.close();
    checks.push(label + " storage, no invalid scene jump");
  }
  for (const mode of ["reduce", "no-preference"]) {
    for (const [from, to] of [
      ["pact", "parcel-i"],
      ["ring-story", "parcel-ii"],
      ["die", "parcel-iii"],
    ]) {
      const context = await browser.newContext({
        viewport: standard,
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 1,
        reducedMotion: mode,
      });
      try {
        await context.addInitScript(
          ({ key, from }) => {
            const gifts =
              from === "die"
                ? ["ring", "vitality"]
                : from === "ring-story"
                  ? ["ring"]
                  : [];
            const flags =
              from === "die"
                ? ["letter-open", "levitated", "rolled"]
                : from === "ring-story"
                  ? ["letter-open", "levitated"]
                  : ["letter-open"];
            localStorage.setItem(
              key,
              JSON.stringify({
                v: 1,
                cardId: "winter-tavern",
                progress: {
                  sceneId: from,
                  furthestId: from,
                  gifts,
                  flags,
                  data: {},
                  completed: false,
                  sound: false,
                },
              }),
            );
          },
          { key, from },
        );
        const page = await context.newPage();
        await page.goto(origin);
        await page
          .getByRole("button", { name: "Продолжить", exact: true })
          .tap();
        await scene(page, from);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(650);
        const el = continueButton(page, from);
        // Walk intermediate text leaves but preserve the final physical unwrap boundary.
        for (
          let n = 0;
          (await el.innerText()).trim() === "Дальше" && n < 20;
          n++
        ) {
          await el.tap();
          await page.waitForTimeout(520);
        }
        assert.equal(await sceneId(page), from);
        const box = await el.boundingBox();
        const x = box.x + box.width / 2,
          y = box.y + box.height / 2;
        await page.touchscreen.tap(x, y);
        await page.waitForTimeout(90);
        await page.touchscreen.tap(x, y);
        await page.waitForTimeout(180);
        assert.equal(
          await page.locator("[data-scene]").getAttribute("data-scene"),
          to,
          mode + " same-spot taps must not confirm " + to,
        );
      } finally {
        await context.close();
      }
    }
  }
  checks.push(
    "real same-coordinate 90ms-apart touches at all three package boundaries, normal/reduced motion",
  );
  if (prod) {
    const { context, page } = await ctx();
    await page.goto(origin + "?debug=1&scene=globe");
    await scene(page, "threshold");
    assert.equal(
      await page.getByRole("button", { name: "Мастерская" }).count(),
      0,
    );
    await page.goto(new URL("../../", origin).href);
    assert.equal(await page.locator('a[href*="winter-tavern"]').count(), 0);
    await page.getByText("Каждому своё письмо", { exact: true }).waitFor();
    await context.close();
    checks.push("production ignores dev scene query");
  }
  assert.deepEqual([...external], [], "non-local resource requests");
  assert.deepEqual([...new Set(errors)], [], "browser errors");
}
try {
  await run();
  console.log(
    JSON.stringify({
      ok: true,
      client,
      browser: browser.version(),
      url: origin,
      frameChecks,
      imageChecks,
      checks,
      shots: shotN,
      errors,
      warnings: [...new Set(warnings)],
      external: [...external],
    }),
  );
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await writeFile(
    join(out, client + ".json"),
    JSON.stringify(
      {
        ok: !process.exitCode,
        client,
        version: browser.version(),
        url: origin,
        frameChecks,
        imageChecks,
        checks,
        shots: shotN,
        errors,
        warnings: [...new Set(warnings)],
        external: [...external],
      },
      null,
      2,
    ),
  );
  await browser.close();
}
