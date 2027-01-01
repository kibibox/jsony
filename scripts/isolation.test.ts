// FILE: scripts/isolation.test.ts
import assert from "node:assert/strict";
import test from "node:test";
import { inspect, packages } from "./isolation.ts";
import { archive } from "./release.ts";

test("source and distribution boundaries", () => {
  assert.throws(() =>
    inspect("package.json", JSON.stringify({ publishConfig: { registry: "https://example.test/" } })),
  );
  assert.throws(() => inspect("notes.md", ["User" + ": Hello", "Assistant" + ": Hello"].join("\n")));
  assert.throws(() => inspect("notes.md", "https://example." + "internal/path"));
  const manifest = (dependencies: Record<string, string>) =>
    inspect("package.json", JSON.stringify({ dependencies }));
  for (const spec of ["file:../other", "git+ssh://example.test/project", "workspace:*", "../other"])
    assert.throws(() => manifest({ sample: spec }));
  assert.throws(() => manifest({ ["@kibibox/" + "sample"]: "1" }));
  manifest({ "@kibibox/jsony": "1" });
  for (const name of [".env.production", "chat-transcript.json", "build.tgz", ".npmrc"])
    assert.throws(() => inspect(name, ""));
  assert.throws(() => inspect("demo.ts", "import " + '"../../outside"'));
  assert.throws(() => inspect("demo.md", "/Users/" + "sample/source"));
  assert.throws(() => inspect("dist/index.js.map", JSON.stringify({ sources: ["../../outside"] })));
  assert.throws(() =>
    inspect(
      "package-lock.json",
      JSON.stringify({
        packages: { "node_modules/example": { resolved: "https://example.test/pkg.tgz" } },
      }),
    ),
  );
  inspect("AGENTS.md", "Review the origin of the data.");
  assert.throws(() =>
    archive("cbor", ["package.json", "README.md", "LICENSE", "dist/index.js", "dist/index.d.ts", ".env"]),
  );
});

test("both npm pack formats must list every workspace", () => {
  const list = ["", "-bson", "-cbor", "-msgpack"].map((suffix) => ({
    name: "@kibibox/jsony" + suffix,
    files: [],
  }));
  assert.deepEqual(packages(list), list);
  assert.deepEqual(packages(Object.fromEntries(list.map((p) => [p.name, p]))), list);
  assert.throws(() => packages(list.slice(1)));
});
