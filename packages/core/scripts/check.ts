// FILE: packages/core/scripts/check.ts

import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
const dependencySource = (_file: string, source: string) => source;
function assertFileHeader(file: string, source: string) {
  if (file.endsWith("kibibox-breadcrumbs.md")) return;
  assert.ok(source.startsWith(`${file.endsWith(".md") ? "<!-- " : "// "}FILE: ${file}`));
}

const root = path.resolve(import.meta.dirname, "..");
const pkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
for (const field of ["dependencies", "peerDependencies", "optionalDependencies"]) {
  assert.equal(Object.keys(pkg[field] ?? {}).length, 0, `${field} must remain empty`);
}
let checked = 0;
async function walk(directory: string): Promise<void> {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (["node_modules", "dist"].includes(entry.name)) continue;
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await walk(filename);
      continue;
    }
    const relative = path.relative(root, filename).split(path.sep).join("/");
    const source = await readFile(filename, "utf8");
    if (filename.endsWith(".ts") || filename.endsWith(".md")) {
      assertFileHeader(`packages/core/${relative}`, source);
      checked++;
    }
    if (
      !relative.startsWith("src/") ||
      !filename.endsWith(".ts") ||
      filename.endsWith(".test.unit.ts") ||
      filename.endsWith("test-support.ts")
    )
      continue;
    for (const match of dependencySource(filename, source).matchAll(
      /\b(?:from\s*|import\s*)(["'])([^"']+)\1/g,
    )) {
      const specifier = match[2] ?? "";
      assert.ok(specifier.startsWith("."), `external core dependency: ${specifier}`);
      assert.ok(
        path.resolve(path.dirname(filename), specifier).startsWith(`${root}${path.sep}`),
        "import escapes package",
      );
    }
    assert.ok(!/\b(?:import|require)\s*\(/.test(source), `dynamic dependency in ${relative}`);
  }
}
await walk(root);
console.log(`JSONY FILE headers: ${checked}; runtime dependency/import boundaries: passed`);

const pluginFiles = new Set(await readdir(path.join(root, "src/plugin")));
for (const file of pluginFiles) {
  if (file === "directory.ts" || !file.endsWith(".ts") || file.endsWith(".test.unit.ts")) continue;
  assert.ok(
    pluginFiles.has(file.replace(/\.ts$/, ".test.unit.ts")),
    `missing colocated plugin test: ${file}`,
  );
}
console.log("JSONY plugin source/test colocation: passed");
