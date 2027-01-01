// FILE: packages/core/src/impl-v1/facade.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { JSONY, type JSONValue, json4y, withJSONYMeta, y4js } from "../index.ts";

const values: JSONValue[] = [
  null,
  true,
  false,
  0,
  1,
  -1,
  0.1,
  Number.MIN_VALUE,
  Number.MAX_VALUE,
  "",
  "John",
  "文",
  "😀",
  "e\u0301",
  "\u0000",
  "\ud800",
  "urn:x",
  '{"a":1}',
  [],
  {},
  [1, null, true],
  { a: 1 },
  { nested: { a: [1, 2] } },
  [[], {}],
  { "": 1 },
  { constructor: "x" },
  Object.fromEntries([["__proto__", 1]]),
  Array.from({ length: 30 }, (_, i) => i),
  { text: "x".repeat(1000) },
  { a: null, b: false, c: ["x"] },
];
for (const [i, value] of values.entries()) {
  test(`facade enrich/plain law JSON ${i}`, () => {
    assert.deepEqual(JSONY.plain(JSONY.enrich(value)), value);
  });
  test(`facade parse JSON text law ${i}`, () => {
    assert.deepEqual(JSONY.plain(JSONY.document.parse(JSON.stringify(value))), value);
  });
  test(`facade stringify preserves canonical metadata ${i}`, () => {
    const node = withJSONYMeta(json4y(value), {
      consumer: { permissions: [true, false, "urn:rule"], schema: "x", query: { a: 1 } },
    });
    assert.deepEqual(JSONY.document.parse(JSONY.document.stringify(node)), node);
  });
  test(`facade simplify law ${i}`, () => {
    assert.deepEqual(JSON.parse(JSONY.simplify(value)), JSONY.plain(value));
  });
  test(`facade JSON and JSONY accepted interchangeably ${i}`, () => {
    const node = json4y(value);
    assert.deepEqual(JSONY.plain(node), JSONY.plain(value));
    assert.equal(JSONY.simplify(node), JSONY.simplify(value));
    assert.equal(JSONY.enrich(node), node);
  });
}
const native: unknown[] = [
  new Date(0),
  /x/g,
  new Map([[1, 2]]),
  new Set([1]),
  new URL("https://example.test"),
  new URLSearchParams("a=1&a=2"),
  new ArrayBuffer(2),
  new SharedArrayBuffer(2),
  new DataView(new ArrayBuffer(2)),
  new Int8Array(1),
  new Uint8Array(1),
  new Uint8ClampedArray(1),
  new Int16Array(1),
  new Uint16Array(1),
  new Int32Array(1),
  new Uint32Array(1),
  new Float32Array(1),
  new Float64Array(1),
  new BigInt64Array(1),
  new BigUint64Array(1),
  new Error("x"),
  new TypeError("x"),
  new RangeError("x"),
  new ReferenceError("x"),
  new SyntaxError("x"),
  new URIError("x"),
  new EvalError("x"),
  new AggregateError([], "x"),
];
for (const [i, value] of native.entries())
  test(`facade default plugin ingress ${i}`, () => {
    const result = y4js(JSONY.document.parse(JSONY.document.stringify(value)));
    assert.equal(Object.getPrototypeOf(result), Object.getPrototypeOf(value));
    assert.deepEqual(JSONY.enrich(result), JSONY.enrich(value));
  });
for (const text of [
  "",
  "{",
  "[1,]",
  "undefined",
  "NaN",
  "null x",
  '{"$m":null}',
  '{"$m":{"type":"what"}}',
  '{"$meta":1}',
  '{"$m":{"type":"array"},"$a":[1]}',
])
  test(`facade malformed text ${text}`, () => assert.throws(() => JSONY.document.parse(text)));
for (const value of [NaN, Infinity, -Infinity, { $m: { type: "reference" }, $v: "opaque" }])
  test(`facade strict projection rejects ${JSON.stringify(value)}`, () => {
    assert.throws(() => JSONY.plain(value));
    assert.throws(() => JSONY.simplify(value));
  });
test("facade frozen identities and string/text distinction", () => {
  assert.ok(Object.isFrozen(JSONY.document));
  assert.ok(Object.isFrozen(JSONY.document.defaultPlugins));
  const fn = JSONY.enrich;
  assert.equal(fn, JSONY.enrich);
  assert.equal(JSONY.plain(JSONY.enrich('"John"')), '"John"');
  assert.equal(JSONY.plain(JSONY.document.parse('"John"')), "John");
  assert.throws(() => JSONY.document.parse(1 as unknown as string));
});
test("facade JSON negative-zero law and canonical wire preservation", () => {
  const value = { n: -0, items: [-0] };
  assert.deepEqual(JSONY.plain(JSONY.enrich(value)), value);
  const node = withJSONYMeta(json4y(value), { offset: -0 });
  assert.deepEqual(JSONY.document.parse(JSONY.document.stringify(node)), node);
  assert.deepEqual(JSON.parse(JSONY.simplify(node)), JSONY.plain(node));
  assert.ok(Object.is(JSONY.plain(JSONY.document.parse("-0")), -0));
});
test("facade parse accepts JSON whitespace without treating enrich strings as text", () => {
  assert.deepEqual(JSONY.plain(JSONY.document.parse(' \n {"a": [1, null]}\t ')), { a: [1, null] });
  assert.equal(JSONY.plain(" [1] "), " [1] ");
});
test("facade does not reinterpret raw compact-schema text as canonical", () => {
  assert.throws(
    () => JSONY.document.parse('{"$m":{"type":"object","schema":"example"},"name":"John"}'),
    TypeError,
  );
});
