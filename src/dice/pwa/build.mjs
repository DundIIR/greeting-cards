import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join, posix } from "node:path";

const faceAssets = [
  "dice/manifest.webmanifest",
  "dice/icon-180.png",
  "dice/icon-192.png",
  "dice/icon-512.png",
  "dice/icon-maskable-512.png",
  "dice/icon.svg",
];

// Vite's output graph, not the entire output directory: no card HTML / card-only JS or art.
export function dicePwa() {
  let config;
  return {
    name: "dice-scoped-offline",
    enforce: "post",
    apply: "build",
    configResolved(value) {
      config = value;
    },
    generateBundle: {
      order: "post",
      async handler(_, bundle) {
        const shell = "dice/index.html";
        if (!bundle[shell] || bundle[shell].type !== "asset")
          throw Error("Missing independent dice entry");
        const origin = "https://dice-build.invalid";
        const basePath = new URL(config.base || "/", origin + "/").pathname;
        const seen = new Set();
        const rawWorker = await readFile(
          join(config.root, "src/dice/pwa/worker-template.mjs"),
          "utf8",
        );
        const workerSource = rawWorker
          .slice(rawWorker.indexOf("export function diceWorker"))
          .replace("export function", "function");
        const hash = createHash("sha256").update(workerSource);
        function path(ref, file) {
          if (!ref || /^(?:data:|blob:|#)/i.test(ref)) return null;
          const url = new URL(ref, origin + posix.join(basePath, file));
          if (url.origin !== origin || !url.pathname.startsWith(basePath))
            throw Error("Dice dependency outside static base: " + ref);
          return decodeURIComponent(url.pathname.slice(basePath.length));
        }
        async function add(name) {
          if (!name || seen.has(name)) return;
          if (
            name.startsWith("cards/") ||
            (name.endsWith(".html") && name !== shell)
          )
            throw Error("Card document in dice worker: " + name);
          seen.add(name);
          const item = bundle[name];
          if (!item) {
            hash
              .update(name)
              .update(await readFile(join(config.publicDir, name)));
            return;
          }
          if (item.type === "chunk") {
            hash.update(name).update(item.code);
            for (const child of [
              ...item.imports,
              ...item.dynamicImports,
              ...(item.referencedFiles || []),
              ...(item.viteMetadata?.importedCss || []),
              ...(item.viteMetadata?.importedAssets || []),
            ])
              await add(child);
            // Selective non-Vite public resources (only when the actual dice graph references them).
            for (const asset of ["art/dice-pouch.webp"])
              if (item.code.includes(asset)) await add(asset);
          } else {
            hash.update(name).update(item.source);
            const content =
              typeof item.source === "string"
                ? item.source
                : new TextDecoder().decode(item.source);
            if (name.endsWith(".css")) {
              for (const m of content.matchAll(
                /url\(\s*(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|((?:\\.|[^()\\\s])+))\s*\)/gi,
              ))
                await add(path((m[1] ?? m[2] ?? m[3]).trim(), name));
            } else if (name === shell) {
              for (const [tag] of content.matchAll(
                /<(?:script|link)\b[^>]*>/gi,
              )) {
                if (
                  /^<link/i.test(tag) &&
                  !/\brel=["'](?:modulepreload|stylesheet|manifest|apple-touch-icon|icon|preload)["']/i.test(
                    tag,
                  )
                )
                  continue;
                const src = tag.match(/\b(?:src|href)=["']([^"']+)["']/i)?.[1];
                if (src) await add(path(src, name));
              }
            }
          }
        }
        await add(shell);
        for (const asset of faceAssets) await add(asset);
        if (![...seen].some((file) => bundle[file]?.type === "chunk"))
          throw Error("Dice worker has no executable entry");
        const revision = hash.digest("hex").slice(0, 20);
        const files = [...seen].sort();
        this.emitFile({
          type: "asset",
          fileName: "dice/sw.js",
          source:
            "// Generated dice-only offline pack.\n(" +
            workerSource +
            ")(" +
            JSON.stringify({ revision, files }) +
            ");\n",
        });
      },
    },
  };
}
