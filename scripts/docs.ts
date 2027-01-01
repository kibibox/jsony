// FILE: scripts/docs.ts
import { verifyLicense } from "./release.ts";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import * as root from "@kibibox/jsony";
import { JSONY } from "@kibibox/jsony";
const core = "packages/core/",
  read = (f: string) => fs.readFileSync(f, "utf8"),
  sync = (f: string, v: string) => {
    if (process.argv.includes("--write") || (process.argv.includes("--sync") && [core + "README.md", core + "SECURITY.md", core + "docs/capabilities.json"].includes(f))) fs.writeFileSync(f, v);
    assert.equal(read(f), v, "Drift in " + f);
  };
const license = verifyLicense(".").toString("utf8");
for (const id of ["core", "cbor", "msgpack", "bson"]) sync("packages/" + id + "/LICENSE", license);
const header = (f: string) => "<!-- FILE: " + core + f + " -->\n";
sync(
  core + "README.md",
  header("README.md") + read("README.md").replace("](docs/sound/JSONY.mp3)", "](https://github.com/kibibox/jsony/blob/main/docs/sound/JSONY.mp3)").replaceAll("(packages/core/docs/", "(docs/"),
);
sync(core + "SECURITY.md", header("SECURITY.md") + read("SECURITY.md"));
const methods = (api: object) =>
  Object.keys(api).filter((key) => typeof Reflect.get(api, key) === "function");
assert.equal(JSONY.document, root.JSONYDocument);
const namespaces = {
  document: {
    path: "JSONY.document",
    compatibilityAlias: "JSONYDocument",
    deprecatedAlias: true,
    directMethods: ["enrich", "plain", "simplify", "asyncEnrich", "asyncStringify"],
    methods: methods(JSONY.document),
    readonlyLists: ["defaultPlugins"],
  },
};
for (const key of namespaces.document.directMethods)
  assert.equal(Reflect.get(JSONY, key), Reflect.get(JSONY.document, key));
const manifest = {
  package: "@kibibox/jsony",
  registry: "https://registry.npmjs.org/",
  adapters: ["@kibibox/jsony-cbor", "@kibibox/jsony-msgpack", "@kibibox/jsony-bson"],
  version: JSON.parse(read(core + "package.json")).version,
  entry: "@kibibox/jsony",
  native: {
    entry: "@kibibox/jsony/native",
    methods: Object.keys((await import("@kibibox/jsony/native")).JSONY),
  },
  methods: methods(JSONY),
  namespaces,
  result: "unknown on restoration",
  environment: "ESM with corresponding native constructors",
  transports: {
    compact: 1,
    annotated: 1,
    binary: {
      profile: 1,
      entry: "@kibibox/jsony/binary",
      methods: ["encode", "decode", "encodeDocument", "decodeDocument", "create"],
      options: ["keys", "prefix", "plugins", "views", "dictionary", "registry", "external", "limits"],
      adapters: [
        ["cbor", "CBOR", "cborg"],
        ["msgpack", "MessagePack", "msgpackr"],
        ["bson", "BSON", "bson"],
      ].map(([id, name, dependency]) => {
        const pkg = JSON.parse(read("packages/" + id + "/package.json"));
        return {
          package: pkg.name,
          name,
          dependency,
          version: pkg.dependencies[dependency!],
          integerKeys: id !== "bson",
          nativeBigInt: id === "cbor",
          sequence: id === "cbor",
          nativeBytes: true,
          browser: true,
        };
      }),
    },
    dictionary: {
      entry: "@kibibox/jsony/dictionary",
      format: 1,
      hash: "SHA-256",
      prepare: ["dictionary", "trainDictionary", "importDictionary"],
      sync: ["dictionaries", "analyzeProperties"],
      errors: [
        "NOT_FOUND",
        "FINGERPRINT_MISMATCH",
        "VERSION_UNSUPPORTED",
        "INVALID_IDENTIFIER",
        "INVALID_MANIFEST",
      ].map((x) => "JSONY_DICTIONARY_" + x),
    },
    storage: {
      entry: "@kibibox/jsony/storage",
      factory: "storage",
      semantic: "jsony:external:1",
      errorClass: "StorageError",
      options: [
        "provider",
        "policy",
        "threshold",
        "concurrency",
        "maxObjects",
        "maxBytes",
        "signal",
        "compact",
      ],
      methods: Object.keys((await import("@kibibox/jsony/storage")).storage()),
      provider: ["put(bytes, signal?) => Promise<string>", "get(id, signal?) => Promise<Uint8Array>"],
      threshold: "byteLength > 8192",
      policies: ["embed", "threshold", "external"],
      retrieval: ["eager", "reference", "lazy"],
      lazy: "explicit load(), retries after rejection",
      limits: { maxObjects: 1024, maxBytes: 268435456, concurrency: 4 },
      errors: [
        ...read(core + "src/storage.ts")
          .split("export type StorageCode =")[1]!
          .split(";")[0]!
          .matchAll(/"([A-Z_]+)"/g),
      ].map((m) => m[1]),
    },
    document: namespaces.document.path,
    async: "platform dependent document policies",
  },
  preserves: ["undefined", "bigint", "graph identity", "cycles", "negative zero", "NaN", "infinities"],
  rejects: ["selected reserved keys", "functions", "symbols", "sparse arrays"],
  plugins: root.defaultSystemPlugins.map((p) => ({
    name: p.name,
    export: Object.keys(root).find((k) => root[k as keyof typeof root] === p),
    mode: "kind" in p ? p.kind : "sync",
    semantic: p.semantic,
  })),
  examples: "examples/run.ts",
};
assert.equal(manifest.plugins.length, 43);
sync(core + "docs/capabilities.json", JSON.stringify(manifest, null, 2) + "\n");
const declarations = fs
  .readdirSync(core + "dist", { recursive: true, encoding: "utf8" })
  .filter((f) => f.endsWith(".d.ts"))
  .sort();
const hash = createHash("sha256");
for (const file of declarations) hash.update(file + "\0" + read(core + "dist/" + file));
sync(
  "docs/api-snapshot.json",
  JSON.stringify(
    {
      root: Object.keys(root).sort(),
      document: Object.keys(JSONY.document),
      compact: [...methods(JSONY.create()), "create"],
      facade: methods(JSONY),
      namespaces,
      declarations: hash.digest("hex"),
    },
    null,
    2,
  ) + "\n",
);
for (const f of [
  "llms.txt",
  "CONTRIBUTING.md",
  "SECURITY.md",
  "docs/compatibility.md",
  "docs/annotated-format.md",
  "docs/compact-format.md",
  "docs/configuration.md",
  "docs/release.md",
  "docs/binary.md",
  "docs/rc2c.md",
  "README.md",
  core + "README.md",
  core + "docs/ai-integration.md",
  core + "docs/api.md",
  core + "docs/facade.md",
  "docs/external-binary-storage.md",
  "docs/comparison.md",
  "docs/dictionaries.md",
  "docs/formats.md",
  "docs/benchmarks.md",
  "packages/bson/README.md",
  "packages/msgpack/README.md",
  "packages/cbor/README.md",
]) {
  const md = read(f);
  for (const [, href] of md.matchAll(/\]\(([^)#]+)\)/g)) {
    assert(href);
    const local = href
      .replace("https://github.com/kibibox/jsony/blob/main/", "")
      .replace("https://github.com/kibibox/jsony/tree/main/", "");
    if (!local.startsWith("https:"))
      assert(fs.existsSync(path.resolve(local === href ? path.dirname(f) : ".", local)), href);
  }
  for (const [, code] of md.matchAll(/```js\n([\s\S]*?)```/g)) {
    assert(code);
    const output = execFileSync(process.execPath, ["--input-type=module", "-e", code], {
      encoding: "utf8",
    }).trim();
    if (code.includes('objects.get("1").length')) assert(output.endsWith("294 8193"));
    const expected = [...code.matchAll(/\/\/ (true|42)$/gm)].map((m) => m[1]);
    if (expected.length) assert.equal(output, expected.join("\n"));
  }
}
console.log("Public declarations, plugin inventory, documentation, links and examples verified");
