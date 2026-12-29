import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { dicePwa } from "./src/dice/pwa/build.mjs";
import { cardStructures } from "./src/engine/static-registry.ts";
function cardsHtml(): Plugin {
  let root = "";
  return {
    name: "static-card-entries",
    enforce: "post",
    configResolved(config) { root = config.root; },
    // Read the editable title on request/build, not as a config dependency.
    transformIndexHtml: {
      order: "pre",
      async handler(html) {
        if (!html.includes("<title data-greeting-station>")) return html;
        const content = JSON.parse(await readFile(join(root, "content/winter-tavern.json"), "utf8"));
        const label = content.global?.station?.label;
        if (typeof label !== "string") throw Error("Missing content.global.station.label");
        const escaped = label.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        return html.replace("<title data-greeting-station></title>", `<title>${escaped}</title>`);
      },
    },
    generateBundle: {
      order: "post",
      handler(_, bundle) {
        const page = bundle["index.html"];
        if (!page || page.type !== "asset") throw Error("Missing built HTML");
        // GitHub Pages serves this file with the real 404 response at the missing URL.
        // The application recognizes the unknown path and renders the winter directory.
        this.emitFile({ type: "asset", fileName: "404.html", source: page.source });
        const seen = new Set<string>();
        for (const card of cardStructures) {
          if (
            !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(card.slug) ||
            seen.has(card.slug) ||
            !card.scenes.length ||
            new Set(card.scenes.map((s) => s.id)).size !== card.scenes.length
          )
            throw Error("Invalid card registry");
          seen.add(card.slug);
          this.emitFile({
            type: "asset",
            fileName: "cards/" + card.slug + "/index.html",
            source: page.source,
          });
        }
      },
    },
  };
}
export default defineConfig({
  plugins: [react(), cardsHtml(), dicePwa()],
  base: "/",
  server: { host: "127.0.0.1", port: 5173 },
  preview: { host: "127.0.0.1" },
  build: {
    sourcemap: false,
    rolldownOptions: {
      input: {
        card: fileURLToPath(new URL("./index.html", import.meta.url)),
        dice: fileURLToPath(new URL("./dice/index.html", import.meta.url)),
      },
    },
  },
});
