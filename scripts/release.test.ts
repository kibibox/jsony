// FILE: scripts/release.test.ts
import fs from "node:fs";
import os from "node:os";
import test from "node:test";
import assert from "node:assert/strict";
import { validate, archive, policy, workspace } from "./release.ts";
import pkg from "../packages/cbor/package.json" with { type: "json" };
test("exact release identities and aligned dependencies", () => {
  workspace();
  validate("cbor", pkg);
  assert.equal(pkg.version, version);
  checkVersion(pkg.version);
  assert.equal(pkg.dependencies["@kibibox/jsony"], pkg.version);
  assert.throws(() => validate("extra", pkg));
  for (const patch of [
    { name: "@kibibox/wrong" },
    { name: "@wrong/jsony-cbor" },
    { version: "0" },
    { version: pkg.version + "-other" },
    { publishConfig: { access: "public", registry: "https://example.test/" } },
    { private: !policy.private },
    { dependencies: { cborg: "7.0.1" } },
    { license: undefined },
    { license: "unknown" },
    { license: "UNLICENSED" },
    { license: "Apache-2.0" },
    { files: ["dist"] },
    { scripts: { install: "example" } },
    ...["0", "workspace:*"].map((value) => ({
      dependencies: { ...pkg.dependencies, "@kibibox/jsony": value },
    })),
  ])
    assert.throws(() => validate("cbor", { ...pkg, ...patch } as Parameters<typeof validate>[1]));
});
test("archive matches the complete production list", () => {
  const files = ["package.json", "README.md", "dist/index.js", "dist/index.d.ts", ...policy.assets];
  archive("cbor", files);
  for (const f of [
    "extra",
    "dist/foo.test.js",
    "src/index.ts",
    "experiments/report",
    "LICENSE.txt",
    "NOTICE",
  ])
    assert.throws(() => archive("cbor", [...files, f]));
  for (const missing of files)
    assert.throws(() =>
      archive(
        "cbor",
        files.filter((f) => f !== missing),
      ),
    );
});

const dirs = [".", ...["core", "cbor", "msgpack", "bson"].map((id) => "packages/" + id)];
function rejection(name: string, mutate: (base: string) => void) {
  test(name, (t) => {
    const base = fs.mkdtempSync(os.tmpdir() + "/jsony-release-");
    t.after(() => fs.rmSync(base, { recursive: true, force: true }));
    for (const dir of dirs) {
      fs.mkdirSync(base + "/" + dir, { recursive: true });
      for (const file of ["package.json", "LICENSE"])
        fs.copyFileSync(dir + "/" + file, base + "/" + dir + "/" + file);
    }
    fs.copyFileSync("package-lock.json", base + "/package-lock.json");
    workspace(base);
    mutate(base);
    assert.throws(() => workspace(base));
  });
}
for (const dir of dirs)
  rejection("missing license in " + dir, (base) => fs.unlinkSync(base + "/" + dir + "/LICENSE"));
rejection("unexpected fifth package", (base) => fs.mkdirSync(base + "/packages/extra"));
rejection("public workspace", (base) => {
  const file = base + "/package.json";
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), private: false }));
});
rejection("package license drift", (base) => fs.appendFileSync(base + "/packages/core/LICENSE", " "));
const approved = fs.readFileSync("LICENSE", "utf8");
for (const [name, body] of Object.entries({
  empty: "",
  placeholder: "MIT License\nCopyright (c) [YEAR] [HOLDER]",
  year: approved.replace("2017", "2026"),
  holder: approved.replace("KibiBox LLP", "Other"),
  author: approved.replace("Fedor Ilinykh and ", ""),
  company: approved.replace(" and KibiBox LLP", ""),
  permission: approved.replace("free of charge", "for a fee"),
  warranty: approved.replace("WITHOUT WARRANTY", "WITH WARRANTY"),
})) {
  rejection("coordinated license replacement: " + name, (base) => {
    assert.notEqual(body, approved);
    for (const dir of dirs) fs.writeFileSync(base + "/" + dir + "/LICENSE", body);
  });
}

import { createHash } from "node:crypto";
import { checkVersion, nextPatch, prepare, preflight, release, verifyLiveDocs } from "./publish.ts";
import { registry, version } from "./release.ts";

test("stable release requires canonical SemVer and a clean verified checkout", () => {
  for (const invalid of ["1.0.1.1", "01.0.0", "1.2", "v1.0.0", "1.0.0-beta", "1.0.0+meta"])
    assert.throws(() => checkVersion(invalid));
  checkVersion("10.20.30");
  assert.throws(() => preflight("?? file", registry, "undefined", () => {}), /Dirty/);
  for (const [global, scope] of [
    ["https://example.test/", registry],
    [registry, "https://example.test/"],
  ] as const)
    assert.throws(() => preflight("", global, scope, () => {}), /registry/);
  assert.throws(
    () =>
      preflight("", registry, registry, () => {
        throw Error("failed verification");
      }),
    /failed verification/,
  );
});

function simulation(t: import("node:test").TestContext) {
  const dir = fs.mkdtempSync(os.tmpdir() + "/jsony-publish-");
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const items = ["", "-cbor", "-msgpack", "-bson"].map((suffix) => {
    const name = "@kibibox/jsony" + suffix;
    const file = dir + "/jsony" + suffix + ".tgz";
    fs.writeFileSync(file, name);
    const dependencies: Record<string, string> = suffix ? { "@kibibox/jsony": version } : {};
    return {
      name,
      file,
      size: Buffer.byteLength(name),
      dependencies,
      sha256: createHash("sha256").update(name).digest("hex"),
      integrity: "sha512-" + createHash("sha512").update(name).digest("base64"),
    };
  });
  const published = new Set<string>(),
    calls: string[] = [];
  const publisher = { user: "publisher", member: true, rights: {} as Record<string, string>, owned: {} };
  const client: Parameters<typeof release>[2] = {
    async listing(name) {
      if (!published.has(name)) return undefined;
      const item = items.find((x) => x.name === name)!;
      return {
        name,
        "dist-tags": { latest: version },
        versions: {
          [version]: {
            name,
            version,
            dependencies: item.dependencies,
            dist: { integrity: item.integrity, tarball: name },
          },
        },
      };
    },
    async download(name) {
      return Buffer.from(name);
    },
    publish(item) {
      calls.push(item.name);
      published.add(item.name);
    },
  };
  const run = (confirm?: () => Promise<boolean>) => release(items, publisher, client, confirm, () => {});
  return { items, published, calls, publisher, client, run };
}
test("check never publishes and initial release verifies core before adapters", async (t) => {
  const { items, calls, run } = simulation(t);
  await run();
  assert.deepEqual([...calls], []);
  await run(async () => true);
  assert.deepEqual(
    calls,
    items.map((x) => x.name),
  );
});
test("publication rejects missing authentication, rights, confirmation and tampered files", async (t) => {
  const { items, calls, publisher, run } = simulation(t);
  publisher.user = "";
  await assert.rejects(run(), /authentication/);
  publisher.user = "publisher";
  publisher.member = false;
  await assert.rejects(run(), /permission/);
  publisher.member = true;
  await assert.rejects(
    run(async () => false),
    /confirmed/,
  );
  fs.writeFileSync(items[2]!.file, Buffer.alloc(items[2]!.size));
  await assert.rejects(
    run(async () => true),
    /unverified/,
  );
  assert.equal(calls.length, 0);
});
test("partial release stops, then resumes only missing packages in order", async (t) => {
  const { items, calls, publisher, client, run } = simulation(t);
  const publish = client.publish;
  client.publish = (item) => {
    if (calls.length === 1) throw Error("adapter failed");
    publish(item);
  };
  await assert.rejects(
    run(async () => true),
    /adapter failed/,
  );
  assert.equal(calls.length, 1);
  publisher.rights[items[0]!.name] = "read-write";
  client.publish = publish;
  await run(async () => true);
  assert.deepEqual(
    calls,
    items.map((x) => x.name),
  );
  for (const item of items) publisher.rights[item.name] = "read-write";
  await run(async () => {
    throw Error("unexpected confirmation");
  });
  assert.equal(calls.length, 4);
});
test("conflicting adapter blocks the entire plan before any publication", async (t) => {
  const { items, published, publisher, calls, client, run } = simulation(t);
  const adapter = items[3]!;
  published.add(adapter.name);
  publisher.rights[adapter.name] = "read-write";
  const listing = client.listing;
  client.listing = async (name) => {
    const result = await listing(name);
    if (result) result.versions[version]!.dist.integrity = "sha512-invalid";
    return result;
  };
  await assert.rejects(
    run(async () => true),
    /integrity conflict/,
  );
  assert.equal(calls.length, 0);
});
test("wrong anonymous registry bytes stop publication after core", async (t) => {
  const { client, calls, run } = simulation(t);
  client.download = async () => Buffer.from("different");
  await assert.rejects(
    run(async () => true),
    /public bytes/,
  );
  assert.deepEqual(calls, ["@kibibox/jsony"]);
});

test("patch progression never rolls into minor or major", () => {
  assert.equal(nextPatch("1.0.99"), "1.0.100");
  assert.equal(nextPatch("2.99.100"), "2.99.101");
  assert.throws(() => nextPatch("1.0.9007199254740991"));
});

test("prepare aligns package and lock versions and leaves the workspace private", (t) => {
  const base = fs.mkdtempSync(os.tmpdir() + "/jsony-prepare-");
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  for (const dir of dirs) {
    fs.mkdirSync(base + "/" + dir, { recursive: true });
    for (const file of ["package.json", "README.md"])
      fs.copyFileSync(dir + "/" + file, base + "/" + dir + "/" + file);
  }
  fs.mkdirSync(base + "/packages/core/docs");
  for (const file of [
    "package-lock.json",
    "CHANGELOG.md",
    "llms.txt",
    "packages/core/docs/ai-integration.md",
  ])
    fs.copyFileSync(file, base + "/" + file);
  const target = nextPatch(version);
  prepare(base, target);
  const read = (file: string) => JSON.parse(fs.readFileSync(base + "/" + file, "utf8"));
  const lock = read("package-lock.json").packages;
  assert.equal(read("package.json").private, true);
  assert.equal(read("package.json").version, lock[""].version);
  for (const dir of dirs.slice(1)) {
    const pkg = read(dir + "/package.json");
    assert.equal(pkg.version, target);
    assert.equal(lock[dir].version, target);
    if (dir !== "packages/core") assert.equal(pkg.dependencies["@kibibox/jsony"], target);
    assert.deepEqual(lock[dir].dependencies, pkg.dependencies);
  }
});

test("publication checks deployed headers, archive instructions and integration metadata", async () => {
  const html = "<small>v" + version + "</small>";
  const pages: Record<string, string> = {
    "": html,
    "docs/": html,
    "benchmarks/": html,
    "getting-started/":
      html +
      ["", "-cbor", "-msgpack", "-bson"].map((s) => "kibibox-jsony" + s + "-" + version + ".tgz").join(" "),
    "llms.txt": "# JSONY " + version + "\n",
    "capabilities.json": JSON.stringify({ version }),
  };
  await verifyLiveDocs(version, async (route) => pages[route]!);
  for (const stale of Object.keys(pages))
    await assert.rejects(
      verifyLiveDocs(version, async (route) =>
        route === stale ? pages[route]!.replaceAll(version, "0.0.0") : pages[route]!,
      ),
    );
  await assert.rejects(
    verifyLiveDocs(version, async (route) => pages[route]!.replace("jsony-bson-", "missing-")),
  );
  await assert.rejects(
    verifyLiveDocs(version, async () => {
      throw Error("offline");
    }),
    /offline/,
  );
});

test("delayed registry visibility never repeats an upload", async (t) => {
  const { items, calls, client, publisher } = simulation(t);
  let waits = 0;
  const listing = client.listing;
  client.listing = async (name) => (waits < 9 ? undefined : listing(name));
  client.download = async (name) => (waits < 20 ? undefined : Buffer.from(name));
  await release(
    items,
    publisher,
    client,
    async () => true,
    () => {},
    version,
    async () => {
      waits++;
    },
  );
  assert.equal(waits, 20);
  assert.deepEqual(
    calls,
    items.map((item) => item.name),
  );
});
test("an existing version with missing bytes blocks publication", async (t) => {
  const { client, calls, run, published, publisher } = simulation(t);
  const name = "@kibibox/jsony";
  published.add(name);
  publisher.rights[name] = "read-write";
  client.download = async () => undefined;
  await assert.rejects(
    run(async () => true),
    /archive not yet available/,
  );
  assert.equal(calls.length, 0);
});
