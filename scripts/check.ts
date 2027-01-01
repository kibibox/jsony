// FILE: scripts/check.ts
import { workspace, validate } from "./release.ts";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

workspace();
const read = (f: string) => JSON.parse(fs.readFileSync(f, "utf8"));
const ids = new Set();
function walk(dir: string, parent: string | null) {
  const doc = read(path.join(dir, "kibibox-breadcrumbs.json"));
  if (fs.existsSync(path.join(dir, "kibibox-breadcrumbs.md")))
    assert(fs.statSync(path.join(dir, "kibibox-breadcrumbs.md")).isFile());
  assert(!ids.has(doc.id), dir);
  ids.add(doc.id);
  if (parent) assert.equal(doc.parent.id, parent, dir);
  for (const [key, child] of Object.entries<{ id: string; kind: string }>(doc.children)) {
    const f = path.join(dir, key);
    assert.equal(path.dirname(f), dir, f);
    assert(fs.existsSync(f), f);
    if (child.kind === "directory") {
      if (!fs.existsSync(path.join(f, "kibibox-breadcrumbs.json"))) continue;
      assert.equal(read(f + "/kibibox-breadcrumbs.json").id, child.id, f);
      walk(f, doc.id);
    } else {
      assert(!ids.has(child.id), f);
      ids.add(child.id);
    }
  }
}
if (fs.existsSync("kibibox-breadcrumbs.json")) walk(".", null);
for (const k of fs.readdirSync("packages", { withFileTypes: true }).filter((x) => x.isDirectory())) {
  const dir = "packages/" + k.name;
  const pkg = read(dir + "/package.json");
  validate(k.name, pkg);
  const req = createRequire(path.resolve(dir, "package.json"));
  for (const key of Object.keys(pkg.exports)) {
    const file = req.resolve(pkg.name + key.slice(1));
    assert(file.startsWith(path.resolve(dir, "dist") + "/"), file);
    assert(fs.existsSync(file.replace(/\.js$/, ".d.ts")), file);
  }
  if (pkg.name === "@kibibox/jsony")
    assert.deepEqual(Object.keys(pkg.dependencies ?? {}), [], "JSONY must have zero runtime dependencies");
}
console.log("Validated ownership identities", ids.size);
