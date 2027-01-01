// FILE: website/tests/run.ts
import { type Campaign, number, pass } from "../src/client/campaign.ts";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";
import { basePath, root, read, site, routes } from "../src/build/config.ts";
import { check } from "../src/build/check.ts";
import { generate } from "../src/build/build.ts";
import { serve } from "../src/build/server.ts";
import { markdown } from "../src/build/content.ts";

const evidence = process.env.JSONY_EVIDENCE;
interface BrowserReport {
  negative: string[];
  hosts: string[];
  requests: Record<string, string[]>;
  viewports: number[];
  examples: Record<string, Record<string, string>>;
  errors: string[];
  chrome?: string;
  reproducible?: boolean;
}
const result: BrowserReport = {
  negative: [],
  hosts: [],
  requests: {},
  viewports: [],
  examples: {},
  errors: [],
};
function save(name: string, data: unknown) {
  if (evidence) fs.writeFileSync(evidence + "/" + name + ".json", JSON.stringify(data, null, 2));
}
for (const invalid of ["//", "/../", "foo", "/x", "/%2f/"]) assert.throws(() => basePath(invalid));
for (const dir of [".", "packages/core", "packages/bson", "packages/msgpack", "packages/cbor"]) {
  const pkg = JSON.parse(read(dir + "/package.json"));
  assert.equal(pkg.private, dir === ".");
  assert.equal(pkg.license, "MIT");
  if (dir !== ".")
    assert.deepEqual(pkg.publishConfig, { access: "public", registry: "https://registry.npmjs.org/" });
  if (dir !== ".") assert.equal(pkg.version, site.version);
  assert.equal(read(dir + "/LICENSE"), read("LICENSE"));
}
assert.equal(new Set(routes.map((r) => r.title)).size, routes.length);
const template = read("website/github/pages.yml.template");
assert.equal(read(".github/workflows/pages.yml"), template);
assert.match(template, /workflow_dispatch:/);
assert.match(template, /push:\s+branches: \[main\]/);
assert.doesNotMatch(template, /pull_request:/);
for (const gate of [
  "github.event.repository.visibility",
  "refs/heads/main",
  "JSONY_PAGES_ENABLED",
  "JSONY_PAGES_STATE",
  "needs: build",
  "enablement: false",
  "path: .dev-artifacts/website",
])
  assert(template.includes(gate));
for (const f of fs.readdirSync(".github/workflows"))
  if (/\.ya?ml$/.test(f) && !read(".github/workflows/" + f).includes("name: Publish JSONY documentation"))
    assert.doesNotMatch(read(".github/workflows/" + f), /pages: write|deploy-pages|id-token: write/);
if (site.state === "private-preview")
  assert(
    !fs
      .readdirSync(".github/workflows")
      .some((f) => /\.ya?ml$/.test(f) && /deploy-pages/.test(read(".github/workflows/" + f))),
  );
const md = markdown("## One\n## One\n> Safe\n\n<script>alert(1)</script>", "README.md", "/").body;
assert(md.includes('id="one-1"') && md.includes("blockquote") && !md.includes("<script>"));
assert.throws(() => markdown("[x](javascript:bad)", "README.md", "/"));
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--disable-background-networking", "--no-first-run"],
});
result.chrome = await browser.version();
try {
  for (const mount of ["/", "/preview/projects/jsony/", "/jsony/", basePath()]) {
    const report = await generate(mount);
    const server = await serve(0, mount);
    const page = await browser.newPage();
    const requests: string[] = [];
    let missing = false;
    page.on("pageerror", (e) => result.errors.push(String(e)));
    page.on("console", (m) => {
      if (m.type() === "error" && !(missing && m.text().includes("404"))) result.errors.push(m.text());
    });
    page.on("requestfailed", (r) => result.errors.push(r.url() + " " + r.failure()?.errorText));
    page.on("request", (r) => {
      requests.push(r.url());
      if (!r.url().startsWith(server.url)) result.errors.push("Unexpected " + r.url());
    });
    const goto = async (path: string, status = 200) => {
      missing = status === 404;
      requests.length = 0;
      const response = await page.goto(server.url + path, { waitUntil: "load" });
      assert(response);
      assert.equal(response.status(), status);
      await page.waitForFunction(() => document.readyState === "complete");
      result.requests[path || "home"] = [...requests].map((u) => u.slice(server.url.length));
      assert.equal(await page.$$eval("main h1", (els) => els.length), 1);
      assert(!requests.some((u) => u.includes("search.")));
    };
    const text = (sel: string) => page.$eval(sel, (el) => el.textContent ?? "");
    const shot = async (name: string) => {
      if (evidence) await page.screenshot({ path: evidence + "/" + name + ".png" });
    };
    const view = async (width: number, height: number) => page.setViewport({ width, height });
    const noOverflow = async () =>
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        page.url() + " overflow",
      );
    try {
      await goto("");
      const play = ".pronunciation button";
      assert(!requests.some((url) => url.endsWith(".mp3")));
      assert.equal(
        await page.$eval(play, (el) => el.getAttribute("aria-label")),
        "Listen to JSONY pronunciation",
      );
      await page.focus(play);
      await page.keyboard.press("Enter");
      await page.waitForSelector('.pronunciation button[aria-label^="Stop"]');
      await page.waitForFunction(
        () => document.querySelector(".pronunciation button")?.textContent === "Stop",
      );
      await page.keyboard.press("Space");
      assert.equal(await text(play), "Listen");
      await page.click(play);
      await page.waitForFunction(
        () => document.querySelector(".pronunciation button")?.textContent === "Stop",
      );
      await page.waitForFunction(
        () => document.querySelector(".pronunciation button")?.textContent === "Listen",
      );
      await page.evaluate(() => {
        HTMLMediaElement.prototype.play = async () => {
          throw new Error("Playback denied");
        };
      });
      await page.click(play);
      await page.waitForSelector(".pronunciation [role=status]:not(:empty)");
      assert.equal(await text(play), "Listen");
      await goto("docs/api/");
      assert((await text("article")).includes("JSONYDocument"));
      assert((await text("article")).includes("Promise<JSONValue>"));
      await page.reload();
      await page.keyboard.press("Tab");
      assert(await page.evaluate(() => document.activeElement?.classList.contains("skip")));
      await page.keyboard.press("Enter");
      await page.waitForFunction(() => location.hash === "#main");
      await goto("playground/");
      assert.match(await text("#checks"), /Shared identity ✓/);
      await goto("absent/deep/", 404);
      assert.match(await text("main"), /Page not found/);
      result.hosts.push(mount);
      if (result.hosts.length < 4) continue;
      await view(1280, 800);
      await shot("404");
      await page.setJavaScriptEnabled(false);
      await goto("getting-started/");
      assert.match(await text("article"), /npm ci/);
      assert(await page.$("article pre code"));
      await page.setJavaScriptEnabled(true);
      for (const [width = 0, height = 0] of [
        [360, 800],
        [390, 844],
        [768, 1024],
        [1280, 800],
        [1440, 900],
        [1920, 1080],
      ]) {
        await view(width, height);
        for (const path of [
          "",
          "getting-started/",
          "docs/",
          "docs/document/",
          "docs/api/",
          "docs/storage/",
          "benchmarks/",
          "playground/",
        ]) {
          await goto(path);
          await noOverflow();
          if (width === 390 || width === 1440)
            await shot((path.split("/").filter(Boolean).join("-") || "home") + "-" + width);
        }
        result.viewports.push(width);
      }
      const snapshot: Campaign = JSON.parse(read("website/src/content/benchmarks.json"));
      for (const [width, theme] of [
        [390, "dark"],
        [1280, "light"],
      ] as const) {
        await view(width, 850);
        await goto("benchmarks/");
        await page.waitForSelector("#family:enabled");
        await page.select("#theme", theme);
        assert.equal(await page.$eval("html", (el) => el.dataset.theme), theme);
        for (const [category, name] of [
          ["A", "rows"],
          ["B", "big"],
          ["C", "connected"],
          ["D", "bytes"],
          ["E", "equal"],
          ["F", "rows"],
        ] as const) {
          await page.select("#family", category);
          await page.select("#fixture", name);
          for (const metric of ["encode", "decode", "round", "bytes", "gzip", "brotli"] as const) {
            await page.select("#metric", metric);
            const expected = snapshot.results.filter(
              (r) => r.category === category && r.name === name && pass(r),
            );
            const bars = await page.$$eval(".reading", (els) =>
              els.map((el) => ({
                id: (el as HTMLElement).dataset.lib,
                value: el.querySelector("progress")!.value,
                text: el.querySelector("b")!.textContent,
                ratio: el.querySelector("span")!.textContent,
              })),
            );
            assert.equal(bars.length, expected.length);
            for (const r of expected) {
              const bar = bars.find((b) => b.id === r.lib)!;
              assert.equal(bar.value, r[metric]);
              assert.equal(
                bar.text,
                number(r[metric]!) + (["encode", "decode", "round"].includes(metric) ? " ms" : " B"),
              );
              assert.equal(
                bar.ratio,
                ["partial", "reference", "lazy"].includes(r.lib)
                  ? ""
                  : (bar.value / bars[0]!.value).toFixed(2) + "×",
              );
            }
          }
          await noOverflow();
        }
        await page.select("#family", "B");
        await page.select("#fixture", "one");
        assert.match(await text(".excluded"), /Native JSON .*Lossy/);
        assert.match(await text("#fidelity + p + .scroll"), /Shared backing/);
        await page.select("#metric", "round");
        await shot("comparison-" + theme);
      }
      await view(390, 844);
      await goto("docs/");
      await page.click("summary");
      await shot("mobile-navigation");
      await page.click('.menu a[href$="/docs/api/"]');
      await page.waitForSelector('article a[href$="capabilities.json"]');
      assert(page.url().endsWith("/docs/api/"));
      await view(1280, 800);
      await goto("docs/graphs/");
      await page.select("#sample", "Mutual references");
      assert.match(await text("#checks"), /Circular identity ✓/);
      await page.select("#sample", "Independent objects");
      assert.doesNotMatch(await text("#checks"), /Shared identity/);
      await page.select("#sample", "Circular object");
      assert.match(await text("#native"), /circular/i);
      await page.$eval("#graph", (el) => el.scrollIntoView());
      await shot("identity");
      await page.select("#theme", "dark");
      await goto("docs/compact/");
      assert.equal(await page.$eval("html", (el) => el.dataset.theme), "dark");
      await shot("dark");
      await view(360, 800);
      await noOverflow();
      await shot("dark-mobile");
      await view(1280, 800);
      await page.select("#theme", "light");
      await goto("");
      const session = await page.createCDPSession();
      await session.send("Browser.grantPermissions", {
        origin: new URL(server.url).origin,
        permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"],
      });
      await page.bringToFront();
      const sample = await text(".terminal pre code");
      await page.click(".terminal .copy");
      await page.waitForFunction(() => document.querySelector(".terminal .copy")?.textContent === "Copied");
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), sample);
      const consumer = fs.mkdtempSync(os.tmpdir() + "/jsony-home-");
      try {
        const pkg = consumer + "/node_modules/@kibibox/jsony";
        fs.mkdirSync(pkg, { recursive: true });
        fs.copyFileSync("packages/core/package.json", pkg + "/package.json");
        fs.cpSync("packages/core/dist", pkg + "/dist", { recursive: true });
        const output = execFileSync(process.execPath, ["--input-type=module"], {
          cwd: consumer,
          input: sample,
          encoding: "utf8",
          timeout: 10000,
        });
        assert.equal(output.trim(), "All round-trip checks passed.");
      } finally {
        fs.rmSync(consumer, { recursive: true, force: true });
      }
      await goto("getting-started/");
      await page.$eval(".copy", (el) => el.scrollIntoView({ block: "center" }));
      await page.click(".copy");
      await page.waitForFunction(() => document.querySelector(".copy")?.textContent === "Copied", {
        timeout: 3000,
      });
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await text("pre"));
      await page.keyboard.down("Control");
      await page.keyboard.press("k");
      await page.keyboard.up("Control");
      await page.waitForSelector("dialog li");
      for (const q of [
        "Date",
        "BigInt",
        "undefined",
        "circular",
        "reference",
        "storage",
        "threshold",
        "CBOR",
        "dictionary",
        "JSONYDocument",
        "JSONY.document",
        "BinaryProvider",
        "lazy",
        "plugins",
      ]) {
        await page.$eval(
          "dialog input",
          (el, q) => {
            el.value = q;
            el.dispatchEvent(new Event("input"));
          },
          q,
        );
        assert(await page.$("dialog li a"), q);
        if (q === "JSONY.document" || q === "JSONYDocument")
          assert((await text("dialog li a")).startsWith("Document API"), q);
      }
      await shot("search");
      await page.$eval("dialog input", (el) => {
        el.value = "nonsensezeroresults";
        el.dispatchEvent(new Event("input"));
      });
      assert.match(await text("dialog output"), /No matches/);
      await page.$eval("dialog input", (el) => {
        el.value = "storage";
        el.dispatchEvent(new Event("input"));
      });
      await page.keyboard.press("ArrowDown");
      assert.equal(await page.evaluate(() => document.activeElement?.tagName), "A");
      await page.keyboard.press("Escape");
      assert(!(await page.$("dialog[open]")));
      await goto("playground/");
      for (const name of await page.$$eval("#sample option", (els) => els.map((el) => el.value))) {
        await page.select("#sample", name);
        result.examples[name] = {};
        for (const format of await page.$$eval("#format option", (els) => els.map((el) => el.value))) {
          await page.select("#format", format);
          const checks = await text("#checks");
          result.examples[name]![format] = checks;
          if (format === "Compact JSONY" || (name === "Shared customer" && format !== "Native JSON"))
            assert(!/lost|Cannot/.test(checks) && checks.includes("✓"), name + " " + format + " " + checks);
          if (name === "Explicit undefined" && format === "Native JSON") assert.match(checks, /lost/);
          if (name === "Circular object" && format === "Compact JSONY") await shot("circular");
          if (name === "Mixed record" && format === "Compact JSONY") {
            await page.$eval(".lab", (el) => el.scrollIntoView());
            await shot("rich");
          }
        }
      }
      await page.select("#format", "Compact JSONY");
      for (const [value = "", expected = ""] of [
        ["{", "Cannot"],
        ["[".repeat(30) + "0" + "]".repeat(30), "Limit"],
        ['{"html":"<img src=x>"}', "✓"],
        [JSON.stringify("€".repeat(4800)), "✓"],
      ]) {
        await page.$eval(
          "#custom",
          (el, s) => {
            if (!(el instanceof HTMLTextAreaElement)) throw Error("Missing custom input");
            el.value = s;
            el.dispatchEvent(new Event("input"));
          },
          value,
        );
        assert((await text("#checks")).includes(expected));
        assert((await text("#wire")).length < 4200);
      }
      assert.match(await text("#size"), /14402/);
      await page.click("#reset");
      await goto("docs/storage/");
      const stats = () =>
        page.$$eval("dd", (els) => els.map((el) => Number(el.textContent.replaceAll(",", ""))));
      await page.select("#payload", "8192");
      assert.equal((await stats())[5], 0);
      await page.select("#payload", "8193");
      assert.deepEqual((await stats()).slice(4), [1, 1, 0, 0]);
      await page.click("#load");
      assert.deepEqual((await stats()).slice(6), [1, 8193]);
      assert.match(await text("#storageStatus"), /verified/);
      await page.select("#policy", "reference");
      assert.deepEqual((await stats()).slice(6), [0, 0]);
      await page.select("#policy", "eager");
      await page.select("#payload", "1048576");
      assert.deepEqual((await stats()).slice(6), [1, 1048576]);
      assert.match(await text("#storageStatus"), /Bytes verified/);
      await shot("storage");
      await page.select("#threshold", "0");
      await page.select("#payload", "1024");
      assert.equal((await stats())[5], 1);
      await view(360, 800);
      for (const r of routes.filter((r) => r.file)) {
        await goto(r.path);
        await noOverflow();
        assert(await page.$("a.skip"));
      }
      assert.deepEqual(result.errors, []);
      assert.equal(read(root + "/capabilities.json"), read("packages/core/docs/capabilities.json"));
      assert(!read(root + "/llms.txt").includes("AGENTS"));
      const tmp = fs.mkdtempSync(os.tmpdir() + "/jsony-site-");
      try {
        fs.cpSync(root, tmp, { recursive: true });
        for (const file of [
          ".env",
          ".git",
          ".idea",
          "node_modules",
          "backup.tgz",
          "private.md",
          "assets/test.js.map",
          "link",
        ]) {
          const name = tmp + "/" + file;
          if (file === "link") fs.symlinkSync("index.html", name);
          else fs.writeFileSync(name, "fixture");
          assert.throws(() => check(tmp, mount));
          fs.unlinkSync(name);
          result.negative.push(file);
        }
        const audio = report.files.find((file) => file.path.endsWith(".mp3"));
        assert(audio);
        fs.writeFileSync(tmp + "/" + audio.path, "substituted audio");
        assert.throws(() => check(tmp, mount));
        fs.copyFileSync(root + "/" + audio.path, tmp + "/" + audio.path);
        result.negative.push("substituted audio");
        const index = tmp + "/index.html";
        for (const bad of ['<a href="#absent">', '<img src="/escape">', "/Users/" + "example/secret"]) {
          fs.writeFileSync(index, read(root + "/index.html") + bad);
          assert.throws(() => check(tmp, mount));
          result.negative.push(bad);
        }
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
      const again = await generate(mount);
      assert.deepEqual(again.files, report.files);
      result.reproducible = true;
      save("routes", routes);
      save("assets", report.files);
      save("links", report.links);
      save(
        "search",
        JSON.parse(read(root + "/" + report.files.find((f) => f.path.startsWith("assets/search."))!.path)),
      );
      save(
        "bundles",
        report.files.filter((f) => f.path.startsWith("assets/")),
      );
      console.log(
        "PASS Chrome, accessibility basics, codecs, storage, search, artifact rejection and reproducibility",
      );
    } finally {
      await page.close();
      await server.close();
    }
  }
} finally {
  await browser.close();
  save("browser-tests", result);
}
