// FILE: scripts/golden.test.ts
// Captured from the preserved RC2C source before version changes.
import test from "node:test";
import assert from "node:assert/strict";
import golden from "./rc2c.json" with { type: "json" };
import { storage } from "@kibibox/jsony/storage";
import { memory } from "../examples/providers.ts";
import { dictionary } from "@kibibox/jsony/dictionary";
import { CBOR } from "@kibibox/jsony-cbor";
import { MessagePack } from "@kibibox/jsony-msgpack";
import { BSON } from "@kibibox/jsony-bson";
const d = await dictionary(["file"]);
function graph() {
  const a = Uint8Array.of(1, 2);
  const x = {
    file: a,
    again: a,
    view: new DataView(a.buffer),
    nested: [a.slice()],
    map: new Map([[1, a]]),
    set: new Set([a]),
  };
  Object.assign(x, { self: x });
  return x as typeof x & { self: unknown };
}
const store = () => storage({ provider: memory(), policy: "external", compact: { prefix: "@" } });
test("RC2C embedded and external graph", async () => {
  const s = store();
  assert.equal(storage().stringify(Uint8Array.of(5)), golden.embedded);
  assert.deepEqual(storage().parse(golden.embedded), Uint8Array.of(5));
  assert.equal(await s.stringifyAsync(graph()), golden.graph);
  const x = await s.parseAsync(golden.graph);
  assert.deepEqual(x, graph());
  assert.equal(x.self, x);
  assert.equal(x.file, x.again);
  assert.equal(x.file, x.map.get(1));
  assert(x.set.has(x.file));
  assert.equal(x.file.buffer, x.view.buffer);
  assert.notEqual(x.file.buffer, x.nested[0]!.buffer);
});
for (const codec of [CBOR, MessagePack, BSON] as const) {
  test(codec.id + " RC2C dictionary and attachment", async () => {
    const c = codec.create({ dictionary: d, prefix: "@" }),
      s = store(),
      x = { file: Uint8Array.of(8) };
    const bytes = Buffer.from(golden[c.id], "hex");
    assert.deepEqual(Buffer.from(await s.encodeAsync(x, c)), bytes);
    assert.deepEqual(await s.decodeAsync(new Uint8Array(bytes), c), x);
  });
}
for (const kind of [
  "Int8Array",
  "Uint8Array",
  "Uint8ClampedArray",
  "Int16Array",
  "Uint16Array",
  "Int32Array",
  "Uint32Array",
  "Float32Array",
  "Float64Array",
  "BigInt64Array",
  "BigUint64Array",
  "Buffer",
  "ArrayBuffer",
  "DataView",
] as const) {
  test("external V1 " + kind, async () => {
    for (const byteLength of [0, 8] as const) {
      const backing = new ArrayBuffer(byteLength);
      const x =
        kind === "Buffer"
          ? Buffer.from(backing)
          : kind === "ArrayBuffer"
            ? backing
            : new (globalThis[kind] as new (b: ArrayBuffer) => ArrayBufferView)(backing);
      const s = storage({ provider: memory(), policy: "external" });
      const wire = JSON.stringify({
        $m: { type: "object", plugin: "jsony:external:1", binary: { kind, byteLength, id: "1" } },
      });
      assert.equal(await s.stringifyAsync(x), wire);
      assert.deepEqual(await s.parseAsync(wire), x);
    }
  });
}
test("threshold options and logical budgets count distinct objects", async () => {
  for (const threshold of [-1, NaN, Infinity, 0.1, "1", 2 ** 53])
    assert.throws(() => storage({ threshold: threshold as number }), { code: "INVALID_OPTIONS" });
  const provider = memory(),
    s = storage({ provider, policy: "threshold", threshold: 1, maxObjects: 1, maxBytes: 2 });
  const x = Uint8Array.of(3, 4);
  const wire = await s.stringifyAsync([x, x, Uint8Array.of(1)]);
  const y = await s.parseAsync(wire);
  assert(Array.isArray(y));
  assert.equal(y[0], y[1]);
  assert.equal(provider.puts, 1);
  await assert.rejects(s.stringifyAsync([x, x.slice()]), { code: "LIMIT" });
  for (const mode of ["lazy", "reference", "eager"] as const)
    await assert.rejects(storage({ maxBytes: 1 }).parseAsync(wire, mode), { code: "LIMIT" });
});

// Produced by the RC2B writer with its locked dependencies.
import historical from "./rc2b.json" with { type: "json" };
for (const codec of [CBOR, MessagePack, BSON] as const) {
  test(codec.id + " RC2B profile and dictionary", () => {
    for (const [i, c] of [codec, codec.create({ dictionary: d })].entries()) {
      const bytes = Uint8Array.from(Buffer.from(historical[codec.id][i]!, "hex"));
      const x = { file: new Date(42) };
      assert.deepEqual(c.decode(bytes), x);
      assert.deepEqual(Uint8Array.from(c.encode(x)), bytes);
    }
  });
}
