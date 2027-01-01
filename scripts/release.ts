// FILE: scripts/release.ts
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";

const read = (file: string) => JSON.parse(fs.readFileSync(file, "utf8"));
export const version: string = read("packages/core/package.json").version;
export const registry = "https://registry.npmjs.org/";
const core = "@kibibox/jsony";
const dependencies = {
  core: {},
  bson: { bson: "8.0.0" },
  msgpack: { msgpackr: "2.1.5" },
  cbor: { cborg: "7.0.1" },
};
export const policy = { private: false, license: "MIT", assets: ["LICENSE"] };

export function verifyLicense(dir: string) {
  const bytes = fs.readFileSync(dir + "/LICENSE");
  // Pin the canonical UTF-8 text independently of every working copy.
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    "1455e4eb70066f96391603df6a7918cb455dfafb9dca0ccd251adb88abb8c970",
    dir + "/LICENSE",
  );
  return bytes;
}

export function validate(
  id: string,
  pkg: Pick<
    typeof import("../packages/core/package.json"),
    | "name"
    | "version"
    | "type"
    | "types"
    | "main"
    | "private"
    | "publishConfig"
    | "license"
    | "files"
    | "repository"
    | "author"
  > & { dependencies?: Record<string, string>; exports: object; scripts?: object },
) {
  assert(Object.hasOwn(dependencies, id));
  assert.equal(pkg.name, id === "core" ? core : core + "-" + id);
  assert.equal(pkg.version, version);
  assert.equal(pkg.type, "module");
  assert.equal(pkg.types, "./dist/index.d.ts");
  assert.equal(pkg.main, "./dist/index.js");
  assert.equal(pkg.private, policy.private);
  assert.deepEqual(pkg.publishConfig, { access: "public", registry });
  assert.equal(pkg.license, policy.license);
  assert(pkg.files.includes("LICENSE"));
  assert.equal(pkg.repository.directory, "packages/" + id);
  assert.equal(pkg.author.name, "Fedor Ilinykh");
  assert.deepEqual(
    pkg.dependencies ?? {},
    id === "core" ? {} : { [core]: version, ...dependencies[id as keyof typeof dependencies] },
  );
  for (const key of [
    "optionalDependencies",
    "peerDependencies",
    "bundledDependencies",
    "bundleDependencies",
    "workspaces",
    "bin",
  ])
    assert(!Object.hasOwn(pkg, key), key);
  assert(!JSON.stringify(pkg).includes("workspace:"));
  for (const key of Object.keys(pkg.scripts ?? {}))
    assert(
      ["test:unit", "build", "typecheck", "lint", "check:files", "benchmark", "benchmark:async"].includes(
        key,
      ),
      key,
    );
  const entries = id === "core" ? ["index", "native", "binary", "dictionary", "storage"] : ["index"];
  assert.deepEqual(
    pkg.exports,
    Object.fromEntries(
      entries.map((name) => [
        name === "index" ? "." : "./" + name,
        { types: "./dist/" + name + ".d.ts", default: "./dist/" + name + ".js" },
      ]),
    ),
  );
}

export function workspace(base = ".") {
  const path = (file: string) => base + "/" + file;
  const root = read(path("package.json"));
  assert.equal(root.private, true);
  assert.equal(root.license, policy.license);
  assert.deepEqual(root.workspaces, ["packages/*"]);
  const lock = read(path("package-lock.json")).packages;
  assert.equal(lock[""].license, root.license);
  const license = verifyLicense(base);
  assert(!fs.existsSync(path("NOTICE")));
  const dirs = fs
    .readdirSync(path("packages"))
    .filter((id) => fs.statSync(path("packages/" + id)).isDirectory());
  assert.deepEqual(dirs.sort(), Object.keys(dependencies).sort());
  for (const id of dirs) {
    const dir = path("packages/" + id + "/");
    const pkg = read(dir + "package.json");
    validate(id, pkg);
    const entry = lock["packages/" + id];
    for (const key of ["name", "version", "license", "dependencies"])
      assert.deepEqual(entry[key], pkg[key], key);
    assert(!fs.existsSync(dir + "NOTICE"));
    assert(verifyLicense(dir).equals(license));
  }
}

export function archive(id: string, paths: readonly string[]) {
  const names = ["package.json", "README.md", ...policy.assets];
  if (id === "core")
    names.push("SECURITY.md", "docs/api.md", "docs/ai-integration.md", "docs/capabilities.json");
  const sources =
    id === "core"
      ? fs
          .readdirSync("packages/core/src", { recursive: true, encoding: "utf8" })
          .filter(
            (f) => f.endsWith(".ts") && !/(^|\/)directory\.ts$|\.test\.unit\.ts$|test-support\.ts$/.test(f),
          )
      : ["index.ts"];
  for (const file of sources)
    for (const ext of [".js", ".d.ts"]) names.push("dist/" + file.slice(0, -3) + ext);
  assert.deepEqual([...paths].sort(), names.sort());
}

// npm ci can cache tarballs without registry metadata. Seed only locked third-party
// resolutions. npm still selects dependencies from the actual consumer tarballs.
export function seedConsumerLock(dir: string) {
  const file = dir + "/package-lock.json";
  const lock = fs.existsSync(file) ? read(file) : { lockfileVersion: 3, packages: { "": {} } };
  for (const [name, entry] of Object.entries<{
    link?: boolean;
    dev?: boolean;
    resolved: string;
    integrity: string;
  }>(read("package-lock.json").packages)) {
    if (name.startsWith("node_modules/") && !entry.link && !entry.dev) {
      assert(entry.resolved.startsWith("https://registry.npmjs.org/") && entry.integrity);
      lock.packages[name] = entry;
    }
  }
  fs.writeFileSync(file, JSON.stringify(lock));
}
