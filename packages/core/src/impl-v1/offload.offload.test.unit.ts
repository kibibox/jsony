// FILE: packages/core/src/impl-v1/offload.offload.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONYNode, js4y, normalizeJSONY, withJSONYMeta, y4js, y4json } from "../index.ts";
import { wire } from "../test-support.ts";
import { objectStore, Payload } from "./offload.test-support.ts";

for (const [name, payload] of [
  ["long text", new Payload("text", "abcdefgh".repeat(8192))],
  ["empty text", new Payload("text", "")],
  ["Blob", new Payload("blob", new Blob(["payload"]))],
  ["empty Blob", new Payload("blob", new Blob([]))],
  ["ArrayBuffer", new Payload("buffer", new Uint8Array([1, 2, 3]).buffer)],
  ["empty ArrayBuffer", new Payload("buffer", new ArrayBuffer(0))],
  ["typed bytes", new Payload("bytes", new Uint8Array([0, 128, 255]))],
] as const)
  test(`offload/load: ${name}`, async () => {
    const store = objectStore(),
      node = js4y(payload, { plugins: [store.plugin] });
    const result = store.load(wire(node));
    assert.equal(result, payload.value);
    if (result instanceof Blob) assert.equal(await result.text(), await (payload.value as Blob).text());
    assert.equal(node.$m.type, "reference");
    assert.ok(JSON.stringify(node).length < 100);
    assert.equal(normalizeJSONY(node), node);
    assert.throws(() => y4js(node), /resolver/);
  });
test("offload: document size independent of payload size", () => {
  const store = objectStore();
  const size = (n: number) =>
    JSON.stringify(js4y(new Payload("text", "x".repeat(n)), { plugins: [store.plugin] })).length;
  assert.equal(size(10), size(100000));
});
test("offload: duplicate payload retains external identity", () => {
  const store = objectStore(),
    payload = new Payload("text", "x");
  const a = js4y(payload, { plugins: [store.plugin] }),
    b = js4y(payload, { plugins: [store.plugin] });
  assert.deepEqual(a, b);
  assert.equal(store.values.size, 1);
});
test("offload: different payloads use different anchors", () => {
  const store = objectStore();
  assert.notDeepEqual(
    js4y(new Payload("text", "a"), { plugins: [store.plugin] }),
    js4y(new Payload("text", "b"), { plugins: [store.plugin] }),
  );
});
test("offload: write failure", () => {
  const store = objectStore();
  store.failWrite = true;
  assert.throws(() => js4y(new Payload("text", "x"), { plugins: [store.plugin] }), /offload failed/);
});
test("offload: read failure", () => {
  const store = objectStore(),
    node = js4y(new Payload("text", "x"), { plugins: [store.plugin] });
  store.failRead = true;
  assert.throws(() => store.load(node), /load failed/);
});
test("offload: missing anchor", () =>
  assert.throws(
    () => objectStore().load({ $m: { type: "reference" }, $v: "memory:missing" }),
    /missing anchor/,
  ));
test("offload: corrupt stored value", () => {
  const store = objectStore(),
    node = js4y(new Payload("text", "x"), { plugins: [store.plugin] });
  store.values.set("memory:1", new Payload("text", 42));
  assert.throws(() => store.load(node), /corrupt/);
});
test("offload: wrong semantic type", () => {
  const store = objectStore(),
    node = js4y(new Payload("text", "x"), { plugins: [store.plugin] });
  assert.throws(
    () => store.load({ ...node, $m: { type: "reference", exact: "payload:blob" } } as JSONYNode),
    /corrupt/,
  );
});
test("offload: unavailable plugin is explicit", () =>
  assert.throws(() => js4y(new Payload("text", "x")), /unsupported/));
test("offload: metadata processing never materializes payload", () => {
  const store = objectStore(),
    node = withJSONYMeta(js4y(new Payload("text", "x"), { plugins: [store.plugin] }), {
      permissions: { read: true },
    });
  store.failRead = true;
  assert.equal(normalizeJSONY(node), node);
  assert.throws(() => y4json(node), /projection/);
});
test("offload: explicit metadata + graph + external reference stays canonical", () => {
  const store = objectStore(),
    ref = js4y(new Payload("text", "age"), { plugins: [store.plugin] });
  const source: { self?: unknown; customer: { name: string; age: Payload }; payload: Payload } = {
    customer: { name: "John", age: new Payload("text", "age") },
    payload: new Payload("text", "note"),
  };
  source.self = source;
  const encoded = withJSONYMeta(js4y(source, { plugins: [store.plugin] }), { exact: "record" });
  assert.equal(normalizeJSONY(wire(encoded)).$m.type, "object");
  assert.throws(() => y4js(encoded), /resolver/);
  assert.equal(store.load(ref), "age");
});
