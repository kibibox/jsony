// FILE: scripts/pack.ts
import { verifyLicense, seedConsumerLock, workspace, validate, archive, policy } from "./release.ts";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { build } from "esbuild";
import { gzipSync } from "node:zlib";
interface BrowserGraph {
  date: Date;
  m: Map<BrowserGraph, Set<BrowserGraph>>;
  s: Set<BrowserGraph>;
  bytes: Uint8Array;
}
workspace();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "jsony-test-"));
const out = path.resolve(".dev-artifacts");
fs.mkdirSync(out, { recursive: true });
const run = (cmd: string, args: string[], cwd = tmp) =>
  execFileSync(cmd, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, NODE_PATH: "", NODE_OPTIONS: "" },
  });
try {
  const packed = JSON.parse(
    run(
      "npm",
      ["pack", "--json", "--ignore-scripts", "--pack-destination", out],
      path.resolve("packages/core"),
    ),
  );
  // npm 11 returns an array. npm 12 keys workspace results by package name.
  const info: {
    name: string;
    filename: string;
    files: { path: string; size: number }[];
    size: number;
    integrity: string;
    unpackedSize: number;
  } = Array.isArray(packed) ? packed[0] : (packed["@kibibox/jsony"] ?? packed);
  assert.equal(info.name, "@kibibox/jsony");
  const sum = (ext: string) => info.files.reduce((n, f) => n + (f.path.endsWith(ext) ? f.size : 0), 0);
  archive(
    "core",
    info.files.map((f) => f.path),
  );
  fs.writeFileSync(tmp + "/package.json", '{"private":true,"type":"module"}');
  run("npm", [
    "install",
    "--ignore-scripts",
    "--offline",
    "--no-audit",
    "--no-fund",
    out + "/" + info.filename,
  ]);
  const pkg = tmp + "/node_modules/@kibibox/jsony";
  assert(!fs.lstatSync(pkg).isSymbolicLink());
  const p = JSON.parse(fs.readFileSync(pkg + "/package.json", "utf8"));
  validate("core", p);
  verifyLicense(pkg);
  assert(
    p.private === policy.private &&
      !Object.keys({ ...p.dependencies, ...p.peerDependencies, ...p.optionalDependencies }).length,
  );
  for (const f of ["README.md", "docs/ai-integration.md", "docs/api.md", "SECURITY.md"]) {
    const md = fs.readFileSync(pkg + "/" + f, "utf8");
    for (const [, href] of md.matchAll(/\]\(([^)#]+)\)/g))
      if (!href!.startsWith("https:")) assert(fs.existsSync(path.resolve(pkg, path.dirname(f), href!)), href);
    if (f === "README.md")
      for (const [, js] of md.matchAll(/```js\n([\s\S]*?)```/g))
        if (!js!.includes("@kibibox/jsony-")) run(process.execPath, ["--input-type=module", "-e", js!]);
  }
  await build({
    entryPoints: ["examples/run.ts", "examples/storage.ts"],
    bundle: true,
    packages: "external",
    platform: "node",
    format: "esm",
    outdir: tmp + "/examples",
  });
  fs.copyFileSync("examples/customer.ts", tmp + "/examples/customer.ts");
  const binary = run(
    "npm",
    ["pack", "--silent", "--ignore-scripts", "--pack-destination", out],
    path.resolve("packages/cbor"),
  ).trim();
  seedConsumerLock(tmp);
  run("npm", ["install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund", out + "/" + binary]);
  const adapter = tmp + "/node_modules/@kibibox/jsony-cbor";
  assert(!fs.lstatSync(adapter).isSymbolicLink());
  const binaryManifest = JSON.parse(fs.readFileSync(adapter + "/package.json", "utf8"));
  validate("cbor", binaryManifest);
  verifyLicense(adapter);
  assert.deepEqual(Object.keys(binaryManifest.dependencies).sort(), ["@kibibox/jsony", "cborg"]);
  assert.deepEqual(
    fs.readdirSync(adapter).sort(),
    ["README.md", "dist", "package.json", ...policy.assets].sort(),
  );
  assert.deepEqual(fs.readdirSync(adapter + "/dist").sort(), ["index.d.ts", "index.js"]);
  for (const [, js] of fs.readFileSync(adapter + "/README.md", "utf8").matchAll(/```js\n([\s\S]*?)```/g))
    run(process.execPath, ["--input-type=module", "-e", js!]);
  const results: Record<string, number> = {};
  for (const node of [process.execPath, ...(process.env.JSONY_NODES?.split(":") ?? [])]) {
    run(node, ["examples/storage.js"]);
    results[run(node, ["-v"]).trim()] = run(node, ["examples/run.js"]).trim().split("\n").length;
  }
  run(path.resolve("node_modules/.bin/tsc"), [
    "--ignoreConfig",
    "--strict",
    "--target",
    "es2022",
    "--module",
    "nodenext",
    "examples/customer.ts",
  ]);
  run(process.execPath, ["examples/customer.js"]);
  const { outputFiles } = await build({
    absWorkingDir: tmp,
    stdin: {
      resolveDir: tmp,
      contents: 'import {JSONY} from "@kibibox/jsony";globalThis.codec=JSONY',
    },
    platform: "browser",
    bundle: true,
    minify: true,
    write: false,
  });
  const bundle = outputFiles[0]!;
  const report: Record<string, unknown> = {
    binary,
    binarySize: fs.statSync(out + "/" + binary).size,
    archive: info.filename,
    size: info.size,
    unpacked: info.unpackedSize,
    js: sum(".js"),
    types: sum(".d.ts"),
    integrity: info.integrity,
    results,
    bundle: bundle.contents.length,
    gzip: gzipSync(bundle.contents).length,
  };
  if (process.argv[2] === "browser") {
    const browser = await (await import("puppeteer-core")).default.launch({
      headless: true,
      executablePath:
        process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      userDataDir: tmp + "/profile",
      args: ["--disable-background-networking", "--no-first-run"],
    });
    try {
      const page = await browser.newPage();
      await page.setOfflineMode(true);
      await page.addScriptTag({ content: bundle.text });
      const input = run(process.execPath, [
        "--input-type=module",
        "-e",
        'import {JSONY as j} from "@kibibox/jsony";console.log(j.stringify(new Date(99)))',
      ]);
      const text = await page.evaluate((t) => {
        const j = (globalThis as typeof globalThis & { codec: typeof import("@kibibox/jsony").JSONY }).codec;
        const graph = { date: j.parse(t), m: new Map(), s: new Set(), bytes: new Uint8Array([1, 2]) };
        graph.m.set(graph, graph.s);
        graph.s.add(graph);
        const b = j.parse(j.stringify(graph)) as BrowserGraph;
        if (b.date.getTime() !== 99 || !b.s.has(b) || b.m.get(b) !== b.s || b.bytes[1] !== 2)
          throw Error("Browser mismatch");
        return j.stringify(b);
      }, input);
      const b = (await import("@kibibox/jsony")).JSONY.parse(text) as BrowserGraph;
      assert(b.date.getTime() === 99 && b.s.has(b) && b.m.get(b) === b.s);
      const bin = (
        await build({
          absWorkingDir: tmp,
          stdin: {
            resolveDir: tmp,
            contents: 'import {CBOR} from "@kibibox/jsony-cbor";globalThis.bin=CBOR',
          },
          platform: "browser",
          bundle: true,
          minify: true,
          write: false,
        })
      ).outputFiles[0]!;
      report.binaryBundle = bin.contents.length;
      report.binaryGzip = gzipSync(bin.contents).length;
      await page.addScriptTag({ content: bin.text });
      const bytes = await page.evaluate(() => [
        ...(globalThis as typeof globalThis & { bin: typeof import("@kibibox/jsony-cbor").CBOR }).bin.encode({
          x: 3n,
          d: new Date(42),
        }),
      ]);
      const value = (await import("@kibibox/jsony-cbor")).CBOR.decode(Uint8Array.from(bytes)) as {
        x: bigint;
        d: Date;
      };
      assert(value.x === 3n && value.d.getTime() === 42);
      report.browser = await browser.version();
    } finally {
      await browser.close();
    }
  }
  console.log(JSON.stringify(report));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
