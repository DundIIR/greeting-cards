import { strict as assert } from "node:assert";
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";

// Run after: npm run build -- --base=/greeting-cards/
// QA_URL may point at a deployed /dice/ instead. No persistent server is started.
const root = resolve("dist");
const prefix = "/greeting-cards/";
const types = { ".html":"text/html", ".js":"application/javascript", ".css":"text/css", ".webp":"image/webp", ".png":"image/png", ".svg":"image/svg+xml", ".woff2":"font/woff2", ".webmanifest":"application/manifest+json" };
const server = process.env.QA_URL ? null : createServer(async (req,res) => {
  try {
    const path = new URL(req.url,"http://127.0.0.1").pathname;
    if (!path.startsWith(prefix)) throw Error("Outside base");
    let file = resolve(root, path.slice(prefix.length));
    if (file !== root && !file.startsWith(root+sep)) throw Error("Outside build");
    if ((await stat(file)).isDirectory()) file=resolve(file,"index.html");
    res.setHeader("Content-Type",types[extname(file)] ?? "application/octet-stream");
    res.end(await readFile(file));
  } catch { res.statusCode=404; res.end(); }
});
if (server) await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
const url = process.env.QA_URL || "http://127.0.0.1:"+server.address().port+prefix+"dice/";
const browsers = resolve(".qa/qa/browsers");
if (!process.env.PLAYWRIGHT_BROWSERS_PATH && existsSync(browsers)) process.env.PLAYWRIGHT_BROWSERS_PATH=browsers;
const {chromium,webkit} = await import("playwright");
const chrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const kinds = ["d4","d6","d8","d10","percent","d12","d20"];
try {
  for (const [name,engine] of [["chromium",chromium],["webkit",webkit]]) {
    if (process.env.QA_ENGINE && process.env.QA_ENGINE !== name) continue;
    const browser = await engine.launch(name==="chromium"&&existsSync(chrome)?{executablePath:chrome}:{});
    try {
      for (const motion of ["no-preference","reduce"]) {
        const c = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:motion});
        c.setDefaultTimeout(10000);
        const p=await c.newPage();
        await p.goto(url); await p.locator(".dice-table").waitFor();
        assert.equal(await p.evaluate(()=>matchMedia("(prefers-reduced-motion: reduce)").matches),motion==="reduce");
        const sound=p.locator(".dice-topbar button[aria-pressed]").nth(1);
        if(await sound.getAttribute("aria-pressed")==="true" && await sound.isEnabled()) await sound.tap();
        for (const kind of motion==="reduce"?kinds:["d20"]) {
          await p.locator(".dice-inventory button[data-kind="+kind+"]").tap();
          await p.locator(".dice-tray--rolling").waitFor();
          const canvas=p.locator(".dice-stage canvas").first();
          const first=await canvas.evaluate(e=>e.toDataURL());
          await p.waitForTimeout(120);
          const next=await canvas.evaluate(e=>e.toDataURL());
          assert.notEqual(first,next, name+" "+motion+" "+kind+" canvas must rotate");
          assert.equal(await p.locator(".dice-total").count(),0);
          await p.locator(".dice-total").waitFor();
        }
        // Fast mode still animates briefly, even with reduced motion.
        await p.locator(".dice-fast-button").tap();
        await p.locator(".dice-inventory button[data-kind=d6]").tap();
        await p.locator(".dice-tray--rolling").waitFor();
        await p.locator(".dice-total").waitFor();
        if (motion==="reduce") {
          const cardUrl=new URL("../cards/winter-tavern/",url).href;
          await p.goto(cardUrl); await p.locator("[data-scene=threshold]").waitFor();
          await p.evaluate(()=>localStorage.setItem("greeting-cards:version-1:winter-tavern",JSON.stringify({
            v:1,cardId:"winter-tavern",progress:{sceneId:"die",furthestId:"die",gifts:["ring","vitality"],flags:["letter-open","levitated"],data:{hp:15},completed:false,sound:false}
          })));
          await p.reload();await p.locator(".gc-button").first().tap();await p.locator("[data-scene=die]").waitFor();
          const stage=p.locator(".gc-die__stage");
          assert.equal(await stage.getAttribute("aria-busy"),"true");
          await p.waitForTimeout(1000);
          assert.equal(await stage.getAttribute("aria-busy"),"true");
          await p.locator(".gc-die__result").waitFor();
          assert.equal(await stage.getAttribute("aria-busy"),"false");
        }
        console.log(name,motion,"PASS",motion==="reduce"?"all seven dice, fast mode, story D20":"normal and fast mode");
        await c.close();
      }
    } finally { await browser.close(); }
  }
} finally { server?.close(); }
