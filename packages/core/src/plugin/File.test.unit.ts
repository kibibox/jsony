// FILE: packages/core/src/plugin/File.test.unit.ts
import assert from "node:assert/strict";
import { asyncTypeCorpus } from "../impl-v1/async.test-support.ts";

asyncTypeCorpus(
  "File",
  () => new File(["hi λ"], "λ.bin", { type: "text/plain", lastModified: 123 }),
  async (v) => {
    assert.ok(v instanceof File);
    assert.equal(v.name, "λ.bin");
    assert.equal(v.lastModified, 123);
    assert.equal(await v.text(), "hi λ");
  },
);

import test from "node:test";
import { BlobPlugin, FilePlugin, JSONY, y4js } from "../index.ts";

test("File and Blob acceptance never overlaps", () => {
  const f = new File([], "empty");
  assert.equal(FilePlugin.accepts(f), true);
  assert.equal(BlobPlugin.accepts(f), false);
});
test("File empty metadata snapshot", async () => {
  const f = y4js(await JSONY.asyncEnrich(new File([], "", { lastModified: -1, type: "TEXT/PLAIN" }))) as File;
  assert.equal(f.size, 0);
  assert.equal(f.name, "");
  assert.equal(f.type, "text/plain");
  assert.equal(f.lastModified, -1);
});
