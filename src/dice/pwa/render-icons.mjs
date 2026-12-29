// Re-rasterize our vector master without an image service or a host font.
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { chromium } from "playwright";
const dest = fileURLToPath(new URL("../../../public/dice/", import.meta.url));
const svg = await readFile(join(dest, "icon.svg"), "utf8");
const systemChrome =
  process.env.ProgramFiles &&
  join(process.env.ProgramFiles, "Google/Chrome/Application/chrome.exe");
const browser = await chromium.launch(
  systemChrome && existsSync(systemChrome)
    ? { executablePath: systemChrome }
    : {},
);
try {
  for (const [size, maskable] of [
    [180, false],
    [192, false],
    [512, false],
    [512, true],
  ]) {
    const page = await browser.newPage({
      viewport: { width: size, height: size },
      deviceScaleFactor: 1,
    });
    const vector = maskable
      ? svg
          .replace(
            '<g id="stone"',
            '<g transform="translate(46 46) scale(.82)"><g id="stone"',
          )
          .replace("</svg>", "</g></svg>")
      : svg;
    await page.setContent(
      "<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>" +
        vector,
    );
    await page.screenshot({
      path: join(
        dest,
        maskable ? "icon-maskable-512.png" : "icon-" + size + ".png",
      ),
    });
    await page.close();
  }
} finally {
  await browser.close();
}
