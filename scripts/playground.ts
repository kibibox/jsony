// FILE: scripts/playground.ts
import { build } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const app = await build({
  entryPoints: ["examples/playground.ts"],
  bundle: true,
  minify: true,
  write: false,
  platform: "browser",
});
const file = resolve(".dev-artifacts/playground/playground.html");
mkdirSync(resolve(".dev-artifacts/playground"), { recursive: true });
writeFileSync(
  file,
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>JSONY · Transport explorer</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;padding:4vw;max-width:1200px;background:#f5f4ef;color:#173735;font:16px/1.5 system-ui}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr));gap:16px}
h1{letter-spacing:-.06em;font-size:clamp(42px,6vw,76px);margin:0;line-height:1}p{margin:8px 0 24px}section,textarea,select{background:white;border:1px solid #d1dcd8;border-radius:10px;padding:16px}
h2{display:flex;justify-content:space-between;gap:1em;font-size:16px;margin:0}small{color:#12695d;font-variant-numeric:tabular-nums}pre,textarea{font:14px/1.5 ui-monospace,monospace;overflow:auto;max-height:290px;white-space:pre-wrap;overflow-wrap:anywhere}select{font:inherit;padding:8px;margin-left:8px}textarea{width:100%;height:110px;margin-top:14px}output{display:block;color:#fff;background:#15584e;padding:14px 16px;margin:18px 0;border-radius:8px}header{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap}
</style>
<header><div><h1>JSONY</h1><p>From memory to JSON and back.</p></div>
<label>Input<select id="sample"><option>Shared customer</option><option>Circular object</option><option>BigInt and undefined</option><option>Typed array</option><option>Custom JSON</option></select></label></header>
<textarea hidden maxlength="50000" aria-label="Ordinary JSON">{"name":"Coffee","price":4.5,"active":true}</textarea><output aria-live="polite"></output><main></main>
<script>${app.outputFiles[0]!.text.replaceAll("</script", "<\\/script")}</script></html>`,
);
console.log(pathToFileURL(file).href);
if (process.argv.includes("--test")) {
  const browser = await (await import("puppeteer-core")).default.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  });
  try {
    const page = await browser.newPage();
    await page.setOfflineMode(true);
    await page.goto(pathToFileURL(file).href);
    for (const name of [
      "Shared customer",
      "Circular object",
      "BigInt and undefined",
      "Typed array",
      "Custom JSON",
    ]) {
      await page.select("select", name);
      const text = await page.$eval("output", (el) => el.textContent);
      if (!text.includes("restored")) throw Error(name + " " + text);
      console.log(name, text);
    }
  } finally {
    await browser.close();
  }
}
