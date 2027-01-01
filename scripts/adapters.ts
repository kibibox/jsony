// FILE: scripts/adapters.ts
import { inspect } from "./isolation.ts";
import { verifyLicense, seedConsumerLock, workspace, validate, archive } from "./release.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";
import puppeteer from "puppeteer-core";
workspace();
const out = path.resolve(".dev-artifacts/packages");
fs.mkdirSync(out, { recursive: true });
const chrome = process.argv.includes("--browser")
  ? await puppeteer.launch({
      headless: true,
      executablePath:
        process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      args: ["--disable-background-networking", "--no-first-run"],
    })
  : null;
const report: Record<string, unknown> = { browser: await chrome?.version() };
let core;
try {
  for (const [id, name, lib] of [
    ["core", "JSONY", undefined],
    ["cbor", "CBOR", "cborg"],
    ["msgpack", "MessagePack", "msgpackr"],
    ["bson", "BSON", "bson"],
  ] as const) {
    const pkg = JSON.parse(fs.readFileSync("packages/" + id + "/package.json", "utf8"));
    validate(id, pkg);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jsony-install-"));
    try {
      const run = (cmd: string, args: string[]) =>
        execFileSync(cmd, args, {
          cwd: dir,
          encoding: "utf8",
          env: { ...process.env, NODE_PATH: "", NODE_OPTIONS: "" },
        });
      const meta = JSON.parse(
        run("npm", [
          "pack",
          "--json",
          "--ignore-scripts",
          "--pack-destination",
          out,
          path.resolve("packages/" + id),
        ]),
      );
      const packed = meta[0] ?? meta[pkg.name] ?? meta,
        file = out + "/" + packed.filename;
      if (!core) core = file;
      archive(
        id,
        packed.files.map((f: { path: string }) => f.path),
      );
      fs.writeFileSync(dir + "/package.json", '{"type":"module","private":true}');
      if (lib) seedConsumerLock(dir);
      run("npm", [
        "install",
        "--offline",
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
        core,
        ...(lib ? [file] : []),
      ]);
      const local = dir + "/node_modules/" + pkg.name;
      verifyLicense(local);
      validate(id, JSON.parse(fs.readFileSync(local + "/package.json", "utf8")));
      for (const codec of ["cborg", "msgpackr", "bson"])
        assert.equal(fs.existsSync(dir + "/node_modules/" + codec), lib === codec);
      assert(!fs.lstatSync(local).isSymbolicLink());
      const lock = JSON.parse(fs.readFileSync(dir + "/package-lock.json", "utf8"));
      for (const dep of Object.keys(lock.packages))
        if (dep.includes("jsony-")) assert(dep.endsWith(pkg.name));
      for (const f of packed.files) inspect(f.path, fs.readFileSync(local + "/" + f.path, "utf8"));
      if (lib) assert(fs.existsSync(dir + "/node_modules/" + lib));
      if (lib)
        for (const f of [local + "/README.md", dir + "/node_modules/@kibibox/jsony/README.md"]) {
          for (const [, js] of fs.readFileSync(f, "utf8").matchAll(/```js\n([\s\S]*?)```/g))
            if (js!.includes(pkg.name)) run(process.execPath, ["--input-type=module", "-e", js!]);
        }
      const simple = "import {" + name + ' as C} from "' + pkg.name + '";';
      const fixture = "const data={when:new Date(12),id:2n,missing:undefined};";
      const source =
        simple +
        fixture +
        'const value:unknown=C.decode(C.encode(data));if(!value||typeof value!=="object"||!("id" in value)||value.id!==2n)throw Error();';
      fs.writeFileSync(dir + "/test.ts", source);
      run(path.resolve("node_modules/.bin/tsc"), [
        "--ignoreConfig",
        "--strict",
        "--module",
        "nodenext",
        "--target",
        "es2022",
        "test.ts",
      ]);
      const nodes = [process.execPath, ...(process.env.JSONY_NODES?.split(":") ?? [])];
      for (const node of nodes) run(node, ["test.js"]);
      const warm = [];
      for (let i = 0; i < 5; i++)
        warm.push(
          Number(
            run(process.execPath, [
              "--input-type=module",
              "-e",
              'const t=performance.now();await import("' + pkg.name + '");console.log(performance.now()-t)',
            ]),
          ),
        );
      const bundle = async (minify: boolean, contents: string) =>
        (
          await build({
            absWorkingDir: dir,
            stdin: { loader: "ts", resolveDir: dir, contents },
            platform: "browser",
            bundle: true,
            write: false,
            minify,
          })
        ).outputFiles[0]!;
      const entry = simple + "globalThis.codec=C;";
      const full = await bundle(false, entry),
        min = await bundle(true, entry);
      if (chrome) {
        const page = await chrome.newPage();
        await page.setOfflineMode(true);
        const code = lib
          ? 'import {dictionary} from "@kibibox/jsony/dictionary";globalThis.prepare=dictionary;'
          : "";
        const storage = lib
          ? ""
          : fs.readFileSync("examples/indexeddb.ts", "utf8").replace("export async", "async") +
            'import {storage} from "@kibibox/jsony/storage";globalThis.storage=storage;globalThis.openDB=indexedStorage;';
        const script = await bundle(true, entry + code + storage);
        await page.goto("about:blank");
        await page.setRequestInterception(true);
        page.on("request", (req) =>
          req.respond({ status: 200, contentType: "text/html", body: "<title>Offline</title>" }),
        );
        await page.setOfflineMode(false);
        await page.goto("http://localhost/");
        await page.setOfflineMode(true);
        await page.addScriptTag({ content: script.text });
        if (!lib)
          report.indexedDB = await page.evaluate(async () => {
            const host = globalThis as typeof globalThis & {
              openDB: typeof import("../examples/indexeddb.ts").indexedStorage;
              storage: typeof import("@kibibox/jsony/storage").storage;
            };
            const db = await host.openDB("jsony-adapter-check");
            try {
              const j = host.storage({ provider: db, threshold: 0 });
              const t = await j.stringifyAsync({ a: new Uint8Array([42]) });
              const ref = (await j.parseAsync(t, "reference")) as { a: { id: string } },
                lazy = (await j.parseAsync(t, "lazy")) as { a: { load(): Promise<Uint8Array> } };
              if (
                !ref.a.id ||
                (await lazy.a.load())[0] !== 42 ||
                ((await j.parseAsync(t)) as { a: Uint8Array }).a[0] !== 42
              )
                throw Error("IndexedDB");
              return true;
            } finally {
              db.close();
            }
          });
        const bytes = run(process.execPath, [
          "--input-type=module",
          "-e",
          simple +
            fixture +
            (lib
              ? 'import {dictionary} from "@kibibox/jsony/dictionary";const d=await dictionary(["id","when"]);console.log(JSON.stringify([...C.create({dictionary:d}).encode(data)]))'
              : "console.log(C.stringify(data))"),
        ]);
        const result = await page.evaluate(
          async ({ wire, bin }) => {
            type Sample = { id: bigint; when: Date; self?: Sample };
            const host = globalThis as typeof globalThis & {
              prepare: typeof import("@kibibox/jsony/dictionary").dictionary;
              codec: typeof import("@kibibox/jsony-cbor").CBOR | typeof import("@kibibox/jsony").JSONY;
            };
            const c =
              "id" in host.codec
                ? host.codec.create({ dictionary: await host.prepare(["id", "when"]) })
                : host.codec;
            if (bin !== !("parse" in c)) throw Error("codec");
            const x = ("parse" in c ? c.parse(wire) : c.decode(Uint8Array.from(JSON.parse(wire)))) as Sample;
            if (x.id !== 2n || x.when.getTime() !== 12 || !Object.hasOwn(x, "missing"))
              throw Error("Node to Chrome");
            x.self = x;
            return "parse" in c ? c.stringify(x) : JSON.stringify([...c.encode(x)]);
          },
          { wire: bytes, bin: !!lib },
        );
        run(process.execPath, [
          "--input-type=module",
          "-e",
          simple +
            (lib
              ? 'import {dictionary} from "@kibibox/jsony/dictionary";const x=C.create({dictionary:await dictionary(["id","when"])}).decode(Uint8Array.from(JSON.parse(process.argv[1])))'
              : "const x=C.parse(process.argv[1])") +
            ";if(x.self!==x||x.id!==2n||x.when.getTime()!==12)throw Error()",
          result,
        ]);
        await page.close();
      }
      report[id] = {
        version: pkg.version,
        archive: packed.size,
        installed: packed.unpackedSize,
        dependencies: pkg.dependencies ?? {},
        resolved: Object.entries<{ version?: string; license?: string }>(lock.packages)
          .filter(([k]) => k && fs.existsSync(dir + "/" + k))
          .map(([k, v]) => [k, v.version, v.license]),
        bundle: full.contents.length,
        min: min.contents.length,
        gzip: gzipSync(min.contents).length,
        importMs: warm,
        integrity: packed.integrity,
      };
      console.log(id, packed.size, min.contents.length);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  if (chrome) fs.writeFileSync(out + "/browser.json", JSON.stringify(report, null, 2));
  fs.writeFileSync(out + "/packages.json", JSON.stringify(report, null, 2));
} finally {
  await chrome?.close();
}
