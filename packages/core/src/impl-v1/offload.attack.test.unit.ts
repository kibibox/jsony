// FILE: packages/core/src/impl-v1/offload.attack.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONYNode, js4y, normalizeJSONY, validateJSONY, withJSONYMeta, y4json } from "../index.ts";
import { objectStore, Payload } from "./offload.test-support.ts";

for (const [name, make] of Object.entries({
  text: () => new Payload("text", "x".repeat(100000)),
  bytes: () => new Payload("bytes", new Uint8Array([0, 127, 255])),
  buffer: () => new Payload("buffer", new Uint8Array([3, 2, 1]).buffer),
  blob: () => new Payload("blob", new Blob(["abc"])),
}))
  test(`offload ${name}: lazy processing, wire, corruption`, async () => {
    const store = objectStore(),
      payload = make();
    const doc = js4y(payload, { plugins: [store.plugin] });
    store.failRead = true;
    validateJSONY(doc);
    assert.equal(normalizeJSONY(doc), doc);
    const copy = JSON.parse(JSON.stringify(withJSONYMeta(doc, { context: { query: "x" } }))) as JSONYNode;
    validateJSONY(copy);
    assert.throws(() => y4json(copy), /projection/);
    store.failRead = false;
    const loaded = store.load(copy);
    if (loaded instanceof Blob && payload.value instanceof Blob)
      assert.equal(await loaded.text(), await payload.value.text());
    else assert.deepEqual(loaded, payload.value);
    store.values.set((doc as { $v: string }).$v, new Payload("text", 123));
    assert.throws(() => store.load(copy), /corrupt/);
  });
test("offload representation bounded across three payload orders of magnitude", () => {
  const lengths = [0, 1000, 1000000].map((size) => {
    const store = objectStore();
    return JSON.stringify(js4y(new Payload("text", "x".repeat(size)), { plugins: [store.plugin] })).length;
  });
  assert.equal(new Set(lengths).size, 1);
});
test("loader refuses same-text local anchor and ordinary string", () => {
  const store = objectStore();
  const doc = js4y(new Payload("text", "x"), { plugins: [store.plugin] }) as { $v: string };
  assert.throws(() => store.load({ $m: { type: "string" }, $v: doc.$v }), /external/);
  assert.throws(() => store.load({ $m: { type: "reference", local: true }, $v: doc.$v }), /dangling/);
});
