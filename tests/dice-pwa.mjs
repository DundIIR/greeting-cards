// Standalone production acceptance, no deployment, system profile, key or external URL.
// node tests/dice-pwa.mjs      QA_ENGINE=webkit selects the locally installed Playwright port.
import { strict as assert } from "node:assert";
import { readFile, mkdir, mkdtemp } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { resolve, join, extname, sep } from "node:path";
import { build } from "vite";
const root = fileURLToPath(new URL("../", import.meta.url));
const qa = join(root, ".qa", "dice-pwa");
await mkdir(qa, { recursive: true });
const run = await mkdtemp(join(qa, "run-"));
const client = process.env.QA_ENGINE || "chromium";
const bases = ["/", "/games/"];
for (const [i, base] of bases.entries())
  await build({
    root,
    base,
    logLevel: "warn",
    build: { outDir: join(run, "out" + i), emptyOutDir: false },
  });
const types = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "application/javascript",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".mp3": "audio/mpeg",
};
let broken = "",
  update = false,
  network = true;
const server = createServer(async (req, res) => {
  let path;
  try {
    path = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (!network || (broken && path.endsWith(broken))) {
    res
      .writeHead(503, {
        "Cache-Control": "no-store",
        "Content-Type": "text/plain; charset=utf-8",
      })
      .end("Offline test: no files served.");
    return;
  }
  const idx = path.startsWith(bases[1]) ? 1 : 0;
  let rel = path.slice(bases[idx].length);
  if (!rel || rel.endsWith("/")) rel += "index.html";
  const out = join(run, "out" + idx),
    full = resolve(out, rel);
  if (!full.startsWith(out + sep)) {
    res.writeHead(404).end();
    return;
  }
  try {
    let bytes = await readFile(full);
    if (update && rel === "dice/sw.js")
      bytes = bytes
        .toString()
        .replace(/"revision":"([a-f0-9]+)"/, '"revision":"qa-update-$1"');
    res
      .writeHead(200, {
        "content-type": types[extname(rel)] || "application/octet-stream",
        "cache-control": "no-store",
      })
      .end(bytes);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const origin = "http://127.0.0.1:" + server.address().port;
if (
  !process.env.PLAYWRIGHT_BROWSERS_PATH &&
  existsSync(join(root, ".qa/qa/browsers"))
)
  process.env.PLAYWRIGHT_BROWSERS_PATH = join(root, ".qa/qa/browsers");
const { chromium, webkit } = await import("playwright");
const chrome =
  process.env.QA_CHROME ||
  (process.env.ProgramFiles &&
    join(process.env.ProgramFiles, "Google/Chrome/Application/chrome.exe"));
const browser = await (client === "webkit" ? webkit : chromium).launch(
  client !== "webkit" && chrome && existsSync(chrome)
    ? { executablePath: chrome }
    : {},
);
const summary = [];
try {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 812 },
    reducedMotion: "reduce",
  });
  ctx.setDefaultTimeout(12000);
  const pages = [];
  for (const base of bases) {
    const page = await ctx.newPage();
    pages.push(page);
    const dice = origin + base + "dice/",
      card = origin + base + "cards/winter-tavern/";
    const errors = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    const urls = [];
    const watch = (req) => urls.push(req.url());
    page.on("request", watch);
    await page.goto(card);
    assert.equal(
      await page.evaluate(() => !!navigator.serviceWorker.controller),
      false,
    );
    assert.equal(
      urls.some((s) => s.includes("/dice/") || /\/assets\/dice-/.test(s)),
      false,
      "No dice assets for card",
    );
    page.off("request", watch);
    await page.evaluate(() => caches.open("pwa-qa:foreign"));
    await page.goto(dice + "?first=yes");
    await page
      .getByRole("heading", { level: 1, name: "Дайсы таверны" })
      .waitFor();
    await page.waitForFunction(
      () =>
        navigator.serviceWorker.controller &&
        document.querySelector("[data-offline-status=ready]"),
      {},
      { timeout: 20000 },
    );
    const { scope, fileList, manifest } = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      const names = (await caches.keys()).filter((k) =>
        k.startsWith("tavern-dice:" + encodeURIComponent(reg.scope) + ":"),
      );
      const fileList = (await (await caches.open(names[0])).keys()).map(
        (q) => new URL(q.url).pathname,
      );
      const manifest = await (
        await fetch(document.querySelector("link[rel=manifest]").href)
      ).json();
      return { scope: reg.scope, fileList, manifest };
    });
    assert.equal(scope, dice);
    assert.equal(manifest.short_name, "Дайсы");
    assert.equal(new URL(manifest.scope, dice).href, dice);
    assert.equal(new URL(manifest.start_url, dice).href, dice);
    assert.ok(fileList.includes(base + "dice/index.html"));
    assert.ok(fileList.includes(base + "art/dice-pouch.webp"));
    assert.ok(
      fileList.every(
        (s) =>
          s.startsWith(base) &&
          !s.slice(base.length).startsWith("cards/") &&
          !/\/assets\/card-/.test(s),
      ),
    );
    const img = await page.evaluate(async () => {
      const sizes = await Promise.all(
        [
          "icon-180.png",
          "icon-192.png",
          "icon-512.png",
          "icon-maskable-512.png",
        ].map(
          (src) =>
            new Promise((resolve) => {
              const im = new Image();
              im.onload = () => resolve([im.width, im.height]);
              im.onerror = () => resolve(null);
              im.src = src;
            }),
        ),
      );
      return sizes;
    });
    assert.deepEqual(img, [
      [180, 180],
      [192, 192],
      [512, 512],
      [512, 512],
    ]);
    // No HTTP cache assistance: origin returns 503 for everything.
    network = false;
    await ctx.setOffline(true);
    const cold = await ctx.newPage();
    await cold.goto(dice + "?offline=yes", { waitUntil: "load" });
    await cold
      .getByRole("heading", { level: 1, name: "Дайсы таверны" })
      .waitFor();
    await cold.locator(".dice-inventory button").first().click();
    await cold.locator(".dice-total").waitFor();
    await cold.getByRole("button", { name: "Сохранить", exact: true }).click();
    await cold.locator("dialog[open] [data-offline-status=ready]").waitFor();
    await cold.locator("dialog[open]").screenshot({
      path: join(
        run,
        client + "-install-" + (base === "/" ? "root" : "base") + ".png",
      ),
    });
    await ctx.setOffline(false); // Origin still returns 503; verify the card is not served from our cache.
    const non = await ctx.newPage();
    const response = await non.goto(card + "?not-cached=1");
    assert.equal(
      response.status(),
      503,
      "Card must not be rescued by dice worker",
    );
    await non.close();
    await cold.close();
    network = true;
    assert.deepEqual(errors, []);
    summary.push(
      base +
        " static clone: scope, manifest & four icon sizes; " +
        fileList.length +
        " precached URLs; cold offline navigation, roll and save instructions; card isolated",
    );
  }
  // Old game remains live, worker waits, only this scope's old cache is cleaned on activation.
  const page = pages[0];
  const before = await page.evaluate(() => caches.keys());
  update = true;
  await page.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration();
    await r.update();
  });
  await page.waitForFunction(
    async () => !!(await navigator.serviceWorker.getRegistration())?.waiting,
  );
  const waiting = await page.evaluate(() => caches.keys());
  assert.equal(waiting.length, before.length + 1);
  const prevRoot = before.find((k) =>
    k.startsWith("tavern-dice:" + encodeURIComponent(origin + "/dice/") + ":"),
  );
  assert.ok(prevRoot);
  await page.close();
  // Observe from an unrelated scope: opening a new game mid-activation can race this check.
  const deadline = Date.now() + 15000;
  while (
    Date.now() < deadline &&
    !(await pages[1].evaluate(
      async (old) => !(await caches.keys()).includes(old),
      prevRoot,
    ))
  )
    await new Promise((resolve) => setTimeout(resolve, 80));
  const after = await pages[1].evaluate(() => caches.keys());
  assert.ok(
    !after.includes(prevRoot),
    JSON.stringify({
      before,
      waiting,
      after,
      registrations: await pages[1].evaluate(async () =>
        (await navigator.serviceWorker.getRegistrations()).map((r) => [
          r.scope,
          r.active?.state,
          r.waiting?.state,
        ]),
      ),
    }),
  );
  assert.ok(after.includes("pwa-qa:foreign"));
  assert.ok(
    before.filter((k) => k !== prevRoot).every((k) => after.includes(k)),
  );
  summary.push(
    "Waiting update while old tab open, atomic activation and preservation of foreign + sibling base caches",
  );
  await ctx.close();
  update = false;
  broken = "/dice/icon-512.png";
  const brokenCtx = await browser.newContext();
  const bad = await brokenCtx.newPage();
  await bad.goto(origin + "/dice/");
  await bad.waitForFunction(
    () => document.querySelector("[data-offline-status=unavailable]"),
    {},
    { timeout: 20000 },
  );
  assert.equal(
    await bad.evaluate(async () =>
      (await caches.keys()).some((k) => k.startsWith("tavern-dice:")),
    ),
    false,
  );
  await brokenCtx.close();
  broken = "";
  summary.push(
    "Incomplete first precache (forced HTTP 503) is removed; UI never promises offline",
  );
  const invitation = await browser.newContext({
    viewport: { width: 375, height: 812 },
  });
  const inv = await invitation.newPage();
  await inv.addInitScript(() => {
    if (!localStorage.getItem("tavern-dice:v1"))
      localStorage.setItem(
        "tavern-dice:v1",
        JSON.stringify({
          version: 1,
          claimed: true,
          rollsCompleted: 2,
          settings: { fast: true, sound: false },
        }),
      );
  });
  await inv.goto(origin + "/dice/");
  assert.equal(await inv.locator("dialog.dice-install[open]").count(), 0);
  await inv.locator(".dice-inventory button").first().click();
  await inv.getByRole("button", { name: "Может быть, позже" }).click();
  await inv.reload();
  await inv.getByRole("heading", { level: 1, name: "Дайсы таверны" }).waitFor();
  assert.equal(await inv.locator("dialog.dice-install[open]").count(), 0);
  await inv.getByRole("button", { name: "Сохранить", exact: true }).click();
  await inv.locator("dialog.dice-install[open]").waitFor();
  await invitation.close();
  summary.push(
    "Invitation after claiming and third completed roll only; dismissal persists; permanent save action still works",
  );
  // OS surfaces are not faked as successful installs. These probes test our adapter and guidance.
  const iph = await browser.newContext({
    viewport: { width: 370, height: 667 },
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
  });
  const guide = await iph.newPage();
  await guide.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (value) => {
          window.__testCopy = value;
        },
      },
    });
    Object.defineProperty(navigator, "share", {
      value: async ({ url }) => {
        window.__testShare = url;
      },
    });
  });
  await guide.goto(origin + "/dice/?test=clean-link");
  await guide.getByRole("button", { name: "Сохранить", exact: true }).click();
  assert.ok(
    (await guide.locator("dialog[open]").innerText()).includes("На экран"),
  );
  await guide.getByRole("button", { name: "Скопировать ссылку" }).click();
  assert.equal(
    await guide.evaluate(() => window.__testCopy),
    origin + "/dice/",
  );
  await guide.getByRole("button", { name: "Поделиться", exact: true }).click();
  assert.equal(
    await guide.evaluate(() => window.__testShare),
    origin + "/dice/",
  );
  const overflow = await guide.evaluate(() => ({
    x: document.documentElement.scrollWidth > innerWidth,
    y: document.documentElement.scrollHeight > innerHeight,
  }));
  assert.deepEqual(overflow, { x: false, y: false });
  await guide
    .locator("dialog[open]")
    .screenshot({ path: join(run, client + "-iphone-guide.png") });
  // Loss of an individual cached resource after install must not leave the ready claim on reopen.
  await guide.locator("dialog[open] [data-offline-status=ready]").waitFor();
  await guide.locator("dialog[open] footer button").last().click();
  await guide.evaluate(async () => {
    const cache = await caches.open(
      (await caches.keys()).find((k) => k.startsWith("tavern-dice:")),
    );
    await cache.delete(new URL("icon-maskable-512.png", location.href));
  });
  await guide.getByRole("button", { name: "Сохранить", exact: true }).click();
  await guide
    .locator("dialog[open] [data-offline-status=unavailable]")
    .waitFor();
  await iph.close();
  const android = await browser.newContext();
  const a = await android.newPage();
  await a.goto(origin + "/dice/");
  await a.getByRole("button", { name: "Сохранить", exact: true }).click();
  await a.evaluate(() => {
    window.__testPromptCount = 0;
    const e = new Event("beforeinstallprompt", { cancelable: true });
    e.prompt = () => {
      window.__testPromptCount++;
      return Promise.resolve();
    };
    e.userChoice = Promise.resolve({ outcome: "dismissed" });
    window.dispatchEvent(e);
  });
  assert.equal(await a.evaluate(() => window.__testPromptCount), 0);
  await a
    .locator("dialog[open]")
    .getByRole("button", { name: "Сохранить на телефон" })
    .click();
  assert.equal(await a.evaluate(() => window.__testPromptCount), 1);
  await android.close();
  const standalone = await browser.newContext();
  await standalone.addInitScript(() => {
    Object.defineProperty(navigator, "standalone", {
      value: true,
      configurable: true,
    });
    localStorage.setItem(
      "tavern-dice:v1",
      JSON.stringify({ version: 1, claimed: true, rollsCompleted: 5 }),
    );
  });
  const sa = await standalone.newPage();
  await sa.goto(origin + "/dice/");
  await sa.getByRole("heading", { name: "Дайсы таверны", level: 1 }).waitFor();
  await sa.waitForTimeout(1250); // One-shot delay is 1100ms; must not appear when installed.
  assert.equal(await sa.locator("dialog.dice-install[open]").count(), 0);
  await sa.getByRole("button", { name: "Сохранить", exact: true }).click();
  await sa.getByText("Ты уже открыл набор как отдельное приложение.").waitFor();
  assert.equal(
    await sa
      .locator("dialog")
      .getByRole("button", { name: "Сохранить на телефон" })
      .count(),
    0,
  );
  await standalone.close();
  summary.push(
    "iPhone guide at 370×667, missing cached file invalidates readiness, native prompt only after click (adapter probe), standalone suppression",
  );

  console.log(client + ": " + summary.join("\n• ") + "\nArtifacts: " + run);
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}
