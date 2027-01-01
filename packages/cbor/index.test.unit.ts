// FILE: packages/cbor/index.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { encode, decode } from "cbor-x";
import { CBOR as B } from "./index.ts";
import { withJSONYMeta } from "@kibibox/jsony";
test("independent CBOR", () => {
  const value = { name: "λ", arr: [1, false, null, 3.5] };
  assert.deepEqual(decode(B.encode(value)), value);
  assert.deepEqual(B.decode(encode(value)), value);
  assert.equal(decode(B.encode(2n ** 100n)), 2n ** 100n);
  assert.deepEqual([...decode(B.encode(new ArrayBuffer(3))).bytes], [0, 0, 0]);
  assert.deepEqual([...B.encode(42)], [24, 42]);
  const doc = withJSONYMeta(42, { currency: "USD" });
  assert.deepEqual(B.decodeDocument(B.encodeDocument(doc)), doc);
});
test("graph, native scalars and sequences", () => {
  const buf = new ArrayBuffer(8);
  new Uint8Array(buf)[0] = 23;
  const x = {
    a: new Uint8Array(buf),
    b: new DataView(buf),
    m: new Map(),
    values: [-0, undefined, NaN, Infinity, 1n, -(2n ** 100n)],
  };
  x.m.set(x, x);
  const bytes = Buffer.from(B.create({ views: "full" }).encode(x));
  const y = B.decode(bytes) as typeof x;
  assert.equal(y.a.buffer, y.b.buffer);
  assert.equal(y.a[0], 23);
  assert.equal(y.m.get(y), y);
  assert.deepEqual(y.values, x.values);
  for (let i = 0; i < bytes.length; i++) assert.throws(() => B.decode(bytes.subarray(0, i)));
  assert.deepEqual([...B.sequence(Buffer.concat([B.encode(1), B.encode(undefined)]))], [1, undefined]);
});
test("reject malformed data", () => {
  for (const hex of [
    "",
    "ff",
    "0102",
    "9affffffff",
    "c001",
    "c201",
    "a2616101616102",
    "61ff",
    "9f01ff",
    `${"81".repeat(520)}00`,
  ])
    assert.throws(() => B.decode(Buffer.from(hex, "hex")), hex);
});
for (const sample of [
  new Date(42),
  /xy/g,
  new Map([[1, true]]),
  new Set(["x"]),
  new URL("https://example.org"),
  new URLSearchParams("a=x"),
  new ArrayBuffer(4),
  new SharedArrayBuffer(4),
  new DataView(new ArrayBuffer(8)),
  new Int8Array(1),
  new Uint8Array(1),
  new Uint8ClampedArray(1),
  new Int16Array(1),
  new Uint16Array(1),
  new Int32Array(1),
  new Uint32Array(1),
  new Float32Array(1),
  new Float64Array(1),
  new BigInt64Array([1n]),
  new BigUint64Array([2n]),
  new Error("x"),
  new RangeError("x"),
  new TypeError("x"),
  new SyntaxError("x"),
  new URIError("x"),
  new ReferenceError("x"),
  new EvalError("x"),
  new AggregateError([1], "x"),
]) {
  test(`${sample.constructor.name} compact and CBOR preserve repeated identity`, async () => {
    const { JSONY } = await import("@kibibox/jsony");
    for (const copy of [
      B.decode(B.encode([sample, sample])),
      JSONY.parse(JSONY.stringify([sample, sample])),
    ]) {
      assert(Array.isArray(copy));
      assert.equal(copy[0], copy[1]);
      assert.deepEqual(copy[0], sample);
      assert.equal(copy[0].constructor, sample.constructor);
    }
  });
}
test("integer dictionary and string keys remain distinct", async () => {
  const { dictionary } = await import("@kibibox/jsony/dictionary");
  const { decode, encode } = await import("cborg");
  const d = await dictionary(["name"]);
  const c = B.create({ dictionary: d });
  const obj = decode(c.encode({ name: "a", "0": "b" }), { useMaps: true });
  const header = obj.get("$J");
  assert.equal(header[3].get(0), "a");
  assert.equal(header[3].get("0"), "b");
  header[3].set(9, 1);
  assert.throws(() => c.decode(encode(obj)), { code: "JSONY_DICTIONARY_INVALID_IDENTIFIER" });
});
