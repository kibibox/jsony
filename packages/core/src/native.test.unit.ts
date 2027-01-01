// FILE: packages/core/src/native.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { JSONY as J } from "./native.ts";
import { JSONY, DatePlugin } from "./index.ts";
test("Seed 739, native graphs retain topology and independent identity", () => {
  let seed = 739;
  const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0);
  for (let i = 0; i < 80; i++) {
    const nodes = Array.from({ length: 12 }, (_, id) => ({ id, links: [] as unknown[] }));
    for (const n of nodes) n.links.push(n, nodes[next() % 12], nodes[next() % 12]);
    const text = J.stringify(nodes);
    assert.equal(text, J.stringify(nodes));
    for (const copy of [J.parse(text), J.decode(J.encode(nodes))] as (typeof nodes)[]) {
      assert.equal(J.stringify(copy), text);
      for (const n of copy) {
        assert.notEqual(n, nodes[n.id]);
        for (const [k, child] of (nodes[n.id]!.links as typeof nodes).entries())
          assert.equal(n.links[k], copy[child.id]);
      }
    }
  }
});
test("Native boundary rejects malformed envelopes, payloads and ambiguous codecs", () => {
  for (const bad of [
    null,
    {},
    { $m: { type: "bogus" } },
    { $m: { type: "number" }, $v: true },
    { $m: { type: "string", jsNumber: true }, $v: "bad" },
    { $m: { type: "reference", local: true }, $v: "absent" },
    { $m: { type: "reference" }, $v: "external" },
    { $m: { type: "object", plugin: "unknown" } },
    { $m: { type: "array" }, $a: [1, 2].map(() => ({ $m: { type: "object", id: "same" } })) },
    {
      $m: { type: "object", plugin: DatePlugin.semantic },
      milliseconds: { $m: { type: "number" }, $v: 1.5 },
    },
  ])
    assert.throws(() => J.parse(JSON.stringify(bad)));
  assert.throws(() => J.parse("{"), SyntaxError);
  const d = J.encode(new Date(0));
  assert.throws(() => J.decode(d, { plugins: [] }));
  assert.throws(() => J.decode(d, { plugins: [DatePlugin, DatePlugin] }));
  assert.deepEqual(J.decode(d), new Date(0));
  assert.deepEqual(JSONY.document.parse(J.stringify(new Date(0))), d);
});
test("Data boundaries, descriptors and reserved keys", () => {
  let calls = 0;
  for (const bad of [
    undefined,
    1n,
    Symbol(),
    () => 1,
    new Date(NaN),
    new Array(3),
    { [Symbol()]: 1 },
    Object.defineProperty({}, "x", { value: 1 }),
    {
      get x() {
        calls++;
        return 0;
      },
    },
    {
      toJSON() {
        calls++;
        return 1;
      },
    },
    Array.from({ length: 270 }).reduce((x) => [x], {}),
  ])
    assert.throws(() => J.stringify(bad));
  assert.equal(calls, 0);
  for (const key of ["$", "$a", "$m", "$v", "$ref", "$id", "$schema", "$gt"])
    assert.throws(() => J.encode({ inner: { [key]: 1 } }));
  const value = JSON.parse('{"__proto__":{"x":1},"constructor":2}');
  const copy = J.parse(J.stringify(value));
  assert.deepEqual(copy, value);
  assert.equal(Object.getPrototypeOf(copy), Object.prototype);
  for (const item of [null, true, "", "🎉", 0, -0, NaN, Infinity, -Infinity, Number.MAX_VALUE])
    assert(Object.is(J.parse(J.stringify(item)), item));
  for (const obj of [
    Object.seal({ x: 1 }),
    Object.freeze({ x: 1 }),
    Object.assign(Object.create(null), { x: 1 }),
  ])
    assert.deepEqual(J.parse(J.stringify(obj)), { x: 1 });
});

test("Native text preserves all standard synchronous constructors and aliases", () => {
  const backing = new ArrayBuffer(24);
  new Uint8Array(backing)[8] = 42;
  const inputs = [
    new Date(0),
    /a/gi,
    new Map(),
    new Set(),
    new URL("https://example.org/path"),
    new URLSearchParams("q=1&q=2"),
    backing,
    new SharedArrayBuffer(8),
    new DataView(backing, 8, 4),
    new Int8Array(backing, 8, 1),
    new Uint8Array(backing, 8, 1),
    new Uint8ClampedArray(backing, 8, 1),
    new Int16Array(backing, 8, 1),
    new Uint16Array(backing, 8, 1),
    new Int32Array(backing, 8, 1),
    new Uint32Array(backing, 8, 1),
    new Float32Array(backing, 8, 1),
    new Float64Array(backing, 8, 1),
    new BigInt64Array(backing, 8, 1),
    new BigUint64Array(backing, 8, 1),
    new Error("x"),
    new TypeError("x"),
    new RangeError("x"),
    new ReferenceError("x"),
    new SyntaxError("x"),
    new URIError("x"),
    new EvalError("x"),
    new AggregateError([1], "group"),
  ];
  const [values, aliases] = J.parse(J.stringify([inputs, [...inputs]])) as [object[], object[]];
  assert.equal(values.length, 28);
  for (const [i, v] of values.entries()) {
    assert.equal(Object.getPrototypeOf(v), Object.getPrototypeOf(inputs[i]!));
    assert.equal(v, aliases[i]);
    assert.notEqual(v, inputs[i]);
    if (ArrayBuffer.isView(v)) {
      assert.equal(v.buffer, values[6]);
      assert.equal(v.byteOffset, 8);
    }
    if (v instanceof Error) assert.equal(v.message, (inputs[i] as Error).message);
    else assert.deepEqual(v, inputs[i]);
  }
});
test("Reject out-of-bounds binary views and prevent fallback to plain JSON", () => {
  const d = JSON.parse(J.stringify(new Uint8Array(1)));
  d.length.$v = 2;
  assert.throws(() => J.decode(d));
  assert.throws(() => J.parse('{"x":1}'));
  assert.throws(() => J.parse('{"$m":{"type":"object","plugin":"foreign"}}'));
});
