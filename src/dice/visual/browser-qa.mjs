// Opt-in raster acceptance against a running Vite instance (not the published bundle).
// QA_URL=http://127.0.0.1:5173/cards/winter-tavern/ QA_ENGINE=webkit node src/dice/visual/browser-qa.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
const localWebKit = resolve(".qa/qa/browsers");
if (!process.env.PLAYWRIGHT_BROWSERS_PATH && existsSync(localWebKit))
  process.env.PLAYWRIGHT_BROWSERS_PATH = localWebKit;
const { chromium, webkit } = await import("playwright");
const wk = process.env.QA_ENGINE === "webkit",
  browser = await (wk ? webkit : chromium).launch({
    headless: true,
    ...(wk ? {} : { channel: "chrome" }),
  });
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 667 },
    deviceScaleFactor: 2,
  });
  await page.goto(
    process.env.QA_URL || "http://127.0.0.1:5173/cards/winter-tavern/",
  );
  const report = await page.evaluate(async () => {
    const { paintDie } = await import("/src/dice/visual/paint.ts");
    const { geometry, restPose, displayedValue, poseAt, rethrowPose } =
      await import("/src/dice/visual/geometry.ts");
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 160;
    const c = canvas.getContext("2d", { willReadFrequently: true });
    if (!c) throw Error("Missing Canvas2D");
    function signature() {
      const pixels = c.getImageData(0, 0, 160, 160).data;
      let hash = 0;
      for (let i = 0; i < pixels.length; i += 7)
        hash = (Math.imul(hash, 31) + pixels[i]) >>> 0;
      return hash;
    }
    let faces = 0,
      moved = 0,
      settled = 0,
      distinct = 0,
      continuous = 0,
      rethrownSettled = 0,
      changedContinuous = 0,
      changedSettled = 0;
    for (const kind of ["d4", "d6", "d8", "d10", "percent", "d12", "d20"]) {
      const samples =
        kind === "d4"
          ? [1, 2, 3, 4]
          : geometry(kind).facets.map((f) => f.value);
      const images = new Set();
      for (const value of samples) {
        paintDie(c, kind, value, 1, 1);
        const rest = signature();
        images.add(rest);
        paintDie(c, kind, value, 0.3, 1);
        const rolling = signature();
        if (rolling !== rest) moved++;
        const previous = poseAt(kind, value, 0.3, 1);
        paintDie(
          c,
          kind,
          value,
          0,
          1,
          rethrowPose(kind, value, 0, 1, previous),
        );
        if (signature() === rolling) continuous++;
        const kicked = rethrowPose(kind, value, 0.4, 1, previous);
        paintDie(c, kind, value, 1, 1, rethrowPose(kind, value, 1, 1, kicked));
        if (signature() === rest) rethrownSettled++;
        // Every possible landing value appears in a transition to a different
        // target. The two samples immediately across the retarget must be
        // pixel-identical before landing on the new face (not the old one).
        const destination =
          samples[(samples.indexOf(value) + 1) % samples.length];
        paintDie(
          c,
          kind,
          destination,
          0,
          1,
          rethrowPose(kind, destination, 0, 1, previous),
        );
        if (signature() === rolling) changedContinuous++;
        const turning = rethrowPose(kind, destination, 0.4, 1, previous);
        paintDie(
          c,
          kind,
          destination,
          1,
          1,
          rethrowPose(kind, destination, 1, 1, turning),
        );
        const newRest = signature();
        paintDie(c, kind, destination, 1, 1);
        if (newRest === signature() && newRest !== rest) changedSettled++;
        paintDie(c, kind, value, 1, 3);
        if (
          signature() === rest &&
          displayedValue(kind, restPose(kind, value)) === value
        )
          settled++;
        faces++;
      }
      distinct += images.size;
    }
    return {
      faces,
      moved,
      settled,
      distinct,
      continuous,
      rethrownSettled,
      changedContinuous,
      changedSettled,
    };
  });
  assert.deepEqual(report, {
    faces: 70,
    moved: 70,
    settled: 70,
    distinct: 70,
    continuous: 70,
    rethrownSettled: 70,
    changedContinuous: 70,
    changedSettled: 70,
  });
  console.log(wk ? "WebKit" : "Chromium", report);
} finally {
  await browser.close();
}
