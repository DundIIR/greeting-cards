// Independent mobile layout QA: fixed outer viewport, native scrolling only inside long text.
// QA_URL selects actual dev/static entry; QA_ENGINE=webkit tests a Windows WebKit port.
// Each size performs a fresh actual tap-through, with no intermediate pagination.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const qa = join(root, ".qa", "qa");
const localBrowsers = join(qa, "browsers");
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
const url = process.env.QA_URL || "http://127.0.0.1:5173/cards/winter-tavern/";
const out = join(qa, "runs", process.env.QA_RUN || "fixed-layout", engine);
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
const logical = [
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
  "wishes",
  "keepsakes",
];
const key = "greeting-cards:version-1:winter-tavern";
const expectedGiftCount = (id) =>
  logical.indexOf(id) >= 11
    ? 3
    : logical.indexOf(id) >= 8
      ? 2
      : logical.indexOf(id) >= 5
        ? 1
        : 0;
const active = (p) => p.locator("[data-scene]").first();
const sceneId = (p) => active(p).getAttribute("data-scene");
const primary = (p) => p.locator(".scene-actions button").first();
const readProgress = (p) =>
  p.evaluate((k) => JSON.parse(localStorage.getItem(k))?.progress, key);
const settle = (p) =>
  p.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((r) =>
      requestAnimationFrame(() =>
        requestAnimationFrame(() => requestAnimationFrame(r)),
      ),
    );
  });
const delay = (p) => p.waitForTimeout(500);
async function inspect(p, label, summary) {
  await settle(p);
  await p.waitForFunction(() => [...document.images].every((x) => x.complete));
  const m = await p.evaluate(() => {
    const main = document.querySelector("[data-scene]"),
      popup = document.querySelector("dialog[open]");
    const frame = popup || main,
      h = visualViewport.height,
      w = visualViewport.width,
      problems = [],
      minFont = [];
    const scrollCandidates = [
      ...frame.querySelectorAll(".story-scroll,.story-notebook-leaf"),
    ].filter((e) => e.getClientRects().length);
    const scroller = scrollCandidates[0] || null;
    const toRect = (r) =>
      [r.left, r.top, r.right, r.bottom].map((x) => Math.round(x * 10) / 10);
    const rendered = (e) => {
      if ((e.closest("details:not([open])") && !e.closest("summary")) || e.closest(".story-folio-panel[aria-hidden=true]"))
        return false;
      const s = getComputedStyle(e);
      const r = e.getBoundingClientRect();
      return (
        e.getClientRects().length &&
        s.visibility !== "hidden" &&
        s.display !== "none" &&
        r.width > 0 &&
        r.height > 0
      );
    };
    const fixedSelectors = popup
      ? ".story-notebook-nav,.story-notebook-controls,.story-guide-close"
      : ".scene-actions,.scene-stage,.scene-world,.shell-tools";
    const fixedRects = () =>
      [...document.querySelectorAll(fixedSelectors)]
        .filter(rendered)
        .map((e) => [
          String(e.className || e.tagName),
          toRect(e.getBoundingClientRect()),
        ]);
    const originalFixed = fixedRects();
    const originalScroll = scroller?.scrollTop || 0;
    if (scroller) scroller.scrollTop = 0;
    const maxScroll = scroller
      ? Math.max(0, scroller.scrollHeight - scroller.clientHeight)
      : 0;
    const scrollBox = scroller?.getBoundingClientRect();
    const clipped = (r, e, allowInner) => {
      // A clipped leaf inside the one intended scroller is permitted only
      // when it can enter that scroller's visible extent over its actual scroll range.
      if (allowInner && scroller && scroller.contains(e)) {
        const top = r.top - scrollBox.top,
          bottom = r.bottom - scrollBox.top;
        if (
          r.left < Math.max(0, scrollBox.left) - 1 ||
          r.right > Math.min(w, scrollBox.right) + 1
        )
          return "inner width";
        if (top < -1 || bottom > scrollBox.height + maxScroll + 1)
          return "unreachable text";
        if (scrollBox.top < -1 || scrollBox.bottom > h + 1)
          return "scroller outside viewport";
        return;
      }
      if (r.left < -1 || r.top < -1 || r.right > w + 1 || r.bottom > h + 1)
        return "viewport";
      for (
        let a = e.parentElement;
        a && a !== document.documentElement;
        a = a.parentElement
      ) {
        const s = getComputedStyle(a);
        if (!/(hidden|clip|auto|scroll)/.test(s.overflowX + " " + s.overflowY))
          continue;
        const b = a.getBoundingClientRect();
        if (
          (/(hidden|clip|auto|scroll)/.test(s.overflowX) &&
            (r.left < b.left - 1 || r.right > b.right + 1)) ||
          (/(hidden|clip|auto|scroll)/.test(s.overflowY) &&
            (r.top < b.top - 1 || r.bottom > b.bottom + 1))
        )
          return a.className || a.tagName;
      }
    };
    const add = (e, type, r, detail) => {
      problems.push({
        type,
        el: String(e.className || e.tagName),
        text: e.textContent?.trim().slice(0, 55),
        rect: toRect(r),
        detail,
      });
    };
    const els = [
      ...frame.querySelectorAll(
        "h1,h2,h3,h4,p,blockquote,summary,button,a,output,label,figcaption",
      ),
    ];
    if (!popup) els.push(...document.querySelectorAll(".shell-tools button"));
    for (const e of els) {
      if (!rendered(e)) continue;
      const r = e.getBoundingClientRect(),
        bad = clipped(r, e, true);
      if (bad) add(e, "box", r, bad);
      if (
        e.matches("button,a,summary") &&
        !e.disabled &&
        !(scroller && scroller.contains(e))
      ) {
        const t = document.elementFromPoint(
          r.left + r.width / 2,
          r.top + r.height / 2,
        );
        if (!t || !e.contains(t))
          add(e, "obstructed", r, String(t?.className || t?.tagName));
      }
      if (e.matches("p,blockquote"))
        minFont.push(Number.parseFloat(getComputedStyle(e).fontSize));
      const tree = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      for (let n = tree.nextNode(); n; n = tree.nextNode()) {
        if (
          !n.nodeValue.trim() ||
          !rendered(n.parentElement) ||
          n.parentElement.closest('[aria-hidden="true"]')
        )
          continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const rr of range.getClientRects()) {
          if (rr.width <= 0 || rr.height <= 0) continue;
          const b = clipped(rr, n.parentElement, true);
          if (b) {
            add(e, "text", rr, b);
            break;
          }
        }
      }
    }
    scrollTo(0, 9999);
    const documentScroll = scrollY;
    const inner = [];
    for (const e of [
      document.scrollingElement,
      document.body,
      main,
      main.querySelector(".scene-reading"),
      popup,
      popup?.querySelector("article"),
    ].filter((e) => e && e !== scroller)) {
      const old = e.scrollTop;
      e.scrollTop = 9999;
      if (e.scrollTop > 1)
        inner.push({
          el: e.className || e.tagName,
          top: e.scrollTop,
          height: e.clientHeight,
          total: e.scrollHeight,
        });
      e.scrollTop = old;
    }
    if (scroller) scroller.scrollTop = 99999;
    const reachedEnd = scroller?.scrollTop || 0;
    const finalFixed = fixedRects();
    if (scroller) scroller.scrollTop = originalScroll;
    return {
      id: main.dataset.scene,
      scrollY: documentScroll,
      inner,
      docH: document.scrollingElement.scrollHeight,
      vh: Math.round(h),
      w,
      sceneH: main.getBoundingClientRect().height,
      problems,
      minFont: minFont.length ? Math.min(...minFont) : null,
      popup: !!popup,
      images: [...frame.querySelectorAll("img")]
        .filter(rendered)
        .map((x) => x.naturalWidth),
      scrollCount: scrollCandidates.length,
      maxScroll,
      reachedEnd,
      scrollerStyle: scroller
        ? [
            getComputedStyle(scroller).overflowY,
            getComputedStyle(scroller).touchAction,
          ]
        : null,
      fixed: JSON.stringify(originalFixed) === JSON.stringify(finalFixed),
    };
  });
  summary.push({ label, ...m });
  const path = join(out, label.replaceAll("/", "-") + ".png");
  const errors = [];
  if (m.scrollY !== 0 || m.docH > m.vh + 1 || Math.abs(m.sceneH - m.vh) > 1)
    errors.push("document size or motion");
  if (m.inner.length)
    errors.push("programmatically scrollable interior outside text");
  if (m.problems.length) errors.push("unreachable text or obstructed content");
  if (m.images.some((n) => n === 0)) errors.push("missing image");
  if (Math.abs(m.reachedEnd - m.maxScroll) > 1)
    errors.push("text end unreachable");
  if (m.scrollCount > 1 || !m.fixed)
    errors.push("multiple text scroll regions or moved fixed controls");
  if (m.id === "threshold" && m.maxScroll > 1)
    errors.push("cover must fit entirely without any scroll");
  if (errors.length) {
    await p.screenshot({ path });
    assert.fail(
      label + ": " + errors.join("; ") + " " + JSON.stringify(m).slice(0, 4000),
    );
  }
  if (process.env.QA_CAPTURE === "1") await p.screenshot({ path });
  return m;
}
async function physicalSwipe(p, c, selector) {
  const el = p.locator(selector);
  const r = await el.boundingBox();
  const before = await el.evaluate((e) => e.scrollTop);
  if (engine === "chromium") {
    const cdp = await c.newCDPSession(p);
    const input = (type, pts) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: pts.map(([x, y], id) => ({ x, y, id })),
      });
    let x = r.x + r.width / 2,
      y = r.y + r.height * 0.8,
      travel = Math.min(210, r.height * 0.65);
    await input("touchStart", [[x, y]]);
    for (let i = 1; i <= 8; i++) {
      await input("touchMove", [[x, y - (travel * i) / 8]]);
      await p.waitForTimeout(18);
    }
    await input("touchEnd", []);
    await p.waitForTimeout(320);
    await cdp.detach();
  } else {
    await el.focus();
    await p.keyboard.press("PageDown");
    await p.waitForTimeout(350);
  }
  const after = await el.evaluate((e) => e.scrollTop);
  assert.ok(after > before, selector + " did not scroll after real input");
  assert.equal(await p.evaluate(() => scrollY), 0);
  return {
    before,
    after,
    method:
      engine === "chromium"
        ? "CDP single-finger touchscreen gesture"
        : "Playwright PageDown with focused region (not Safari touch)",
  };
}
async function runOne(w, h) {
  const result = { w, h, frames: [], scenes: [], errors: [], ok: false };
  let p = null;
  const prefix = w + "x" + h;
  const c = await browser.newContext({
    viewport: { width: w, height: h },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
  });
  try {
    p = await c.newPage();
    p.setDefaultTimeout(7500);
    p.on("pageerror", (e) => result.errors.push(String(e)));
    p.on("response", (r) => {
      if (r.status() >= 400) result.errors.push(r.status() + ": " + r.url());
    });
    p.on("console", (m) => {
      if (m.type() === "error") result.errors.push(m.text());
    });
    await p.goto(url);
    await active(p).waitFor();
    const check = (label) => inspect(p, prefix + "-" + label, result.frames);
    for (const [i, id] of logical.entries()) {
      await p.locator('[data-scene="' + id + '"]').waitFor();
      await settle(p);
      result.scenes.push(id);
      if (id !== "threshold")
        assert.equal(
          (await readProgress(p)).gifts.length,
          expectedGiftCount(id),
        );
      await delay(p);
      if (id === "letter") {
        await check("letter-sealed");
        await primary(p).tap();
        await p.getByText("Привет!", { exact: true }).waitFor();
        await delay(p);
      }
      if (id === "ring") {
        await check("ring-initial");
        assert.equal(await primary(p).count(), 0);
        await p.getByRole("button", { name: /Не верю/ }).tap();
        await primary(p).waitFor();
        await delay(p);
      }
      if (id === "vitality") {
        await p.getByRole("button", { name: "Уменьшить здоровье" }).tap();
        await p.getByRole("button", { name: "Увеличить здоровье" }).tap();
        await delay(p);
      }
      if (id === "die") {
        assert.equal(await p.locator(".gc-die button").count(), 0);
        await p.locator(".gc-die__result").waitFor();
        await primary(p).waitFor();
        await delay(p);
      }
      if (id === "globe") {
        await primary(p).waitFor({ timeout: 15000 });
        await delay(p);
      }
      if (id === "edition")
        assert.match(
          await p.locator(".gc-art.gc-seal").getAttribute("aria-label"),
          /0?65\s+из\s+500/,
        );
      const layout = await check(id);
      if (w === 370 && id === "letter" && layout.maxScroll > 2) {
        result.storyGesture = await physicalSwipe(p, c, ".story-scroll");
        await check("letter-after-gesture");
      }
      if (id === "ring-story") {
        await delay(p);
        await p.getByRole("button", { name: "Узнать секрет фокуса" }).tap();
        const dialog = p.getByRole("dialog");
        await dialog.waitFor();
        const m = await check("guide");
        if (w === 370 && m.maxScroll > 2) {
          result.guideGesture = await physicalSwipe(
            p,
            c,
            ".story-notebook-leaf",
          );
          await check("guide-after-gesture");
        }
        await delay(p);
        await dialog.locator(".story-guide-close").tap();
        await dialog.waitFor({ state: "hidden" });
      }
      if (id === "deck-story") {
        const folios = p.locator(".story-folios .story-folio");
        assert.equal(await folios.count(), 4);
        for (let j = 0; j < 4; j++) {
          await folios.nth(j).locator(".story-folio-trigger").tap();
          await delay(p);
          assert.notEqual(await folios.nth(j).getAttribute("open"), null);
          await check("folio-" + (j + 1));
          await folios.nth(j).locator(".story-folio-trigger").tap();
          await delay(p);
        }
      }
      if (id === "keepsakes") break;
      await delay(p);
      await (
        id === "die"
          ? p.getByRole("button", {
              name: "Продолжить приключение",
              exact: true,
            })
          : primary(p)
      ).tap();
      await p.locator('[data-scene="' + logical[i + 1] + '"]').waitFor();
    }
    const done = await readProgress(p);
    assert.equal(done.completed, true);
    assert.deepEqual(done.gifts, ["ring", "vitality", "deck"]);
    const bookmark = p.getByRole("button", { name: /История колоды/i });
    await delay(p);
    await bookmark.tap();
    await p.locator('[data-scene="deck-story"]').waitFor();
    await check("bookmark-deck-story");
    const back = p.getByRole("button", { name: "К закладкам", exact: true });
    await delay(p);
    await back.tap();
    await p.locator('[data-scene="keepsakes"]').waitFor();
    assert.deepEqual(result.errors, []);
    result.ok = true;
  } catch (e) {
    result.failure = String(e);
    console.error(prefix, String(e));
    if (p)
      try {
        await p.screenshot({ path: join(out, prefix + "-failed.png") });
      } catch {}
  } finally {
    await c.close();
    await writeFile(
      join(out, prefix + ".json"),
      JSON.stringify(result, null, 2),
    );
    console.log(
      JSON.stringify({
        w,
        h,
        ok: result.ok,
        scenes: result.scenes.length,
        frames: result.frames.length,
        error: result.failure,
        storyGesture: result.storyGesture,
        guideGesture: result.guideGesture,
      }),
    );
  }
  return result;
}
const wanted = process.env.QA_SIZES?.split(",") || null,
  todo = sizes.filter(([w, h]) => !wanted || wanted.includes(w + "x" + h)),
  results = [];
try {
  const concurrency = Math.max(
    1,
    Math.min(3, Number(process.env.QA_CONCURRENCY) || 2),
  );
  for (let i = 0; i < todo.length; i += concurrency)
    results.push(
      ...(await Promise.all(
        todo.slice(i, i + concurrency).map((s) => runOne(...s)),
      )),
    );
} finally {
  await browser.close();
}
const aggregate = {
  ok: results.every((r) => r.ok),
  engine,
  version: browser.version(),
  url,
  results,
  frames: results.reduce((a, r) => a + r.frames.length, 0),
};
if (!aggregate.ok) process.exitCode = 1;
await writeFile(join(out, "report.json"), JSON.stringify(aggregate, null, 2));
console.log(
  JSON.stringify({
    ok: aggregate.ok,
    engine,
    version: aggregate.version,
    cases: results.length,
    frames: aggregate.frames,
  }),
);
