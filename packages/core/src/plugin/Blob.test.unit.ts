// FILE: packages/core/src/plugin/Blob.test.unit.ts
import assert from "node:assert/strict";
import { asyncTypeCorpus } from "../impl-v1/async.test-support.ts";

asyncTypeCorpus(
  "Blob",
  () => new Blob([new Uint8Array([0, 255, 128]), "λ"], { type: "application/octet-stream" }),
  async (v) => {
    assert.ok(v instanceof Blob);
    assert.deepEqual([...new Uint8Array(await v.arrayBuffer())], [0, 255, 128, 206, 187]);
    assert.equal(v.type, "application/octet-stream");
  },
);

import test from "node:test";
import { JSONY, y4js } from "../index.ts";

for (const [name, payload] of [
  ["empty", ""],
  ["unicode", "👩🏽‍💻\u0000λ"],
  ["representative-large", "x".repeat(16384)],
] as const)
  test(`Blob ${name} exact content`, async () => {
    const b = new Blob([payload]);
    const r = y4js(await JSONY.asyncEnrich(b)) as Blob;
    assert.equal(await r.text(), payload);
  });
test("[adversarial] Blob arrayBuffer failure identity", async () => {
  const original = Blob.prototype.arrayBuffer,
    error = new Error("materialize");
  Blob.prototype.arrayBuffer = async () => {
    throw error;
  };
  try {
    await assert.rejects(JSONY.asyncEnrich(new Blob()), (e) => e === error);
  } finally {
    Blob.prototype.arrayBuffer = original;
  }
});
test("[adversarial] Blob custom fields reject", async () => {
  await assert.rejects(JSONY.asyncEnrich(Object.assign(new Blob(), { secret: 1 })), /custom/);
});
test("[adversarial] Blob shadow accessor cannot execute during materialization", async () => {
  let reads = 0;
  const b = new Blob();
  Object.defineProperty(b, "arrayBuffer", {
    get() {
      reads++;
      throw new Error("getter");
    },
  });
  await assert.rejects(JSONY.asyncEnrich(b));
  assert.equal(reads, 0);
});
