// FILE: packages/core/src/impl-v1/js.boundaries.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONValue, js4y, json4y, y4js, y4json } from "../index.ts";

const numbers = [
  0,
  -0,
  Number.MIN_VALUE,
  -Number.MIN_VALUE,
  Number.MAX_VALUE,
  -Number.MAX_VALUE,
  Number.MIN_SAFE_INTEGER,
  Number.MAX_SAFE_INTEGER,
  2 ** 53,
  -(2 ** 53),
  0.1,
  -0.1,
  Number.EPSILON,
  1e-300,
  1e300,
  NaN,
  Infinity,
  -Infinity,
  1n,
];
for (const [index, value] of numbers.entries())
  test(`numeric boundary ${index}: ${String(value)}`, () => {
    if (typeof value === "bigint") {
      assert.throws(() => js4y(value), /unsupported/);
      return;
    }
    const encoded = js4y(value);
    assert.ok(Object.is(y4js(JSON.parse(JSON.stringify(encoded))), value));
    if (!Number.isFinite(value) || Object.is(value, -0)) {
      assert.equal(encoded.$m.type, "string");
      assert.throws(() => y4json(encoded), /projection/);
    } else assert.ok(Object.is(y4json(json4y(value)), value));
    if (!Number.isFinite(value)) assert.throws(() => json4y(value), /finite/);
  });
const strings = [
  "",
  "ascii",
  "日本語",
  "العربية",
  "שלום",
  "😀👩‍👩‍👧‍👦",
  "e\u0301",
  "\u200b\u200d",
  "\u202eabc",
  "\n\r\t",
  '"\\',
  "\u0000\u0001\u001f",
  "x".repeat(100000),
  "urn:example:allowed-by:pin",
  '{"$m":{"type":"reference"}}',
  "$m",
  "$a",
  "$v",
  "reference",
  "\ud800",
  "\udfff",
];
for (const [index, value] of strings.entries())
  test(`Unicode/string boundary ${index}`, () => {
    const encoded = json4y(value);
    assert.equal(encoded.$m.type, "string");
    assert.equal(y4json(JSON.parse(JSON.stringify(encoded))), value);
    assert.equal(y4js(js4y(value)), value);
  });
for (const key of [
  "",
  "0",
  "01",
  "__proto__",
  "constructor",
  "prototype",
  "toString",
  "valueOf",
  "hasOwnProperty",
])
  test(`own hostile key ${JSON.stringify(key)}`, () => {
    const value = Object.fromEntries([[key, { safe: true }]]);
    for (const restored of [y4json(json4y(value)), y4js(js4y(value))]) {
      assert.deepEqual(restored, value);
      assert.equal(Object.getPrototypeOf(restored), Object.prototype);
      assert.ok(Object.hasOwn(restored as object, key));
    }
    assert.equal(Object.hasOwn(Object.prototype, "safe"), false);
  });
for (const kind of [
  "getter",
  "setter",
  "nonenumerable",
  "symbol",
  "array-extra",
  "sparse",
  "custom-prototype",
])
  test(`unsupported descriptors: ${kind}`, () => {
    let calls = 0;
    const value: object =
      kind === "sparse"
        ? new Array(3)
        : kind === "array-extra"
          ? Object.assign([], { extra: 1 })
          : kind === "custom-prototype"
            ? Object.create({ x: 1 })
            : {};
    if (kind === "getter")
      Object.defineProperty(value, "x", {
        enumerable: true,
        get() {
          calls++;
          return 1;
        },
      });
    if (kind === "setter")
      Object.defineProperty(value, "x", {
        enumerable: true,
        set(_v) {
          calls++;
        },
      });
    if (kind === "nonenumerable") Object.defineProperty(value, "x", { value: 1 });
    if (kind === "symbol") Object.assign(value, { [Symbol("x")]: 1 });
    assert.throws(() => json4y(value as JSONValue), TypeError);
    assert.throws(() => js4y(value), TypeError);
    assert.equal(calls, 0);
  });
