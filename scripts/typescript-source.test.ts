// FILE: scripts/typescript-source.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { violations, renamesFacade } from "./typescript-source.ts";

test("source archives and Git indexes enforce the same language policy", (t) => {
  const root = mkdtempSync(join(tmpdir(), "jsony-policy-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const add = (path: string, contents = "") => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), contents);
  };
  const check = () => violations(root, new Set(["scripts/tool.ts"]));
  for (const file of [
    "scripts/tool.ts",
    "packages/core/dist/index.js",
    "node_modules/pkg/a.cjs",
    ".dev-artifacts/site.js",
  ])
    add(file);
  assert.deepEqual(check(), []);
  const bad = [
    "index.JS",
    "scripts/foo.mjs",
    "examples/a.cjs",
    "website/client.jsx",
    "packages/core/src/index.js",
    "new/sub/tool.MJS",
    "new/uncovered.ts",
  ];
  for (const file of bad) add(file);
  assert.deepEqual(
    check()
      .map((s) => s.split(" ")[0])
      .sort(),
    bad.sort(),
  );
  add(".gitignore", "dist/");
  execFileSync("git", ["init", "-q"], { cwd: root });
  execFileSync("git", ["add", "-f", "packages/core/dist/index.js"], { cwd: root });
  assert(check().some((s) => s.startsWith("packages/core/dist/index.js ")));
});

test("only the canonical facade can supply the JSONY binding", () => {
  const alias = ["JSONYDocument", "as", "JSONY"].join(" ");
  assert(renamesFacade("import { " + alias + ' } from "pkg"'));
  assert(renamesFacade('export { documentFacade /* legacy */ as\n JSONY } from "pkg"'));
  assert(renamesFacade('const {JSONYDocument:JSONY}=await import("pkg")'));
  assert(!renamesFacade('import { JSONY, JSONYDocument } from "pkg"'));
  assert(!renamesFacade("export const JSONYDocument = JSONY.document"));
  assert(!renamesFacade("// import { " + alias + ' } from "pkg"\nconst fixture = ' + JSON.stringify(alias)));
});
