// FILE: packages/core/src/impl-v1/js.matrix.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { js4y, json4y, y4js, y4json } from "../index.ts";
import { wire } from "../test-support.ts";

const native: [string, unknown][] = [
  ["null", null],
  ["boolean", true],
  ["string", "文"],
  ["number", 1.25],
  ["object", { a: 1 }],
  ["array", [1, null]],
];
for (const [name, value] of native)
  test(`JS LOSSLESS: ${name}`, () => assert.deepEqual(y4js(wire(js4y(value))), value));
for (const value of [NaN, Infinity, -Infinity, -0])
  test(`JS extended number: ${String(value)} ${Object.is(value, -0) ? "negative-zero" : ""}`, () => {
    const node = js4y(value);
    assert.equal(node.$m.type, "string");
    assert.equal(node.$m.jsNumber, true);
    assert.ok(Object.is(y4js(wire(node)), value));
    assert.throws(() => y4json(node), /projection/);
  });
class Unknown {
  value = 1;
}
const unsupported: [string, () => unknown][] = [
  ["undefined", () => undefined],
  ["bigint", () => 123n],
  ["Date", () => new Date(0)],
  ["RegExp", () => /a/gi],
  ["URL", () => new URL("https://example.test/a")],
  ["Map", () => new Map([[1, 2]])],
  ["Set", () => new Set([1])],
  ["ArrayBuffer", () => new ArrayBuffer(4)],
  ["DataView", () => new DataView(new ArrayBuffer(4))],
  ["Int8Array", () => new Int8Array([1])],
  ["Uint8Array", () => new Uint8Array([1])],
  ["Uint8ClampedArray", () => new Uint8ClampedArray([255])],
  ["Int16Array", () => new Int16Array([1])],
  ["Uint16Array", () => new Uint16Array([1])],
  ["Int32Array", () => new Int32Array([1])],
  ["Uint32Array", () => new Uint32Array([1])],
  ["Float32Array", () => new Float32Array([0.5])],
  ["Float64Array", () => new Float64Array([NaN])],
  ["BigInt64Array", () => new BigInt64Array([1n])],
  ["BigUint64Array", () => new BigUint64Array([1n])],
  ["Error", () => new Error("x")],
  ["TypeError", () => new TypeError("x")],
  ["Blob", () => new Blob(["x"])],
  ["File", () => new File(["x"], "x.txt")],
  ["plain class", () => new Unknown()],
  ["custom prototype", () => Object.create({ custom: true })],
  ["function", () => () => 1],
  ["symbol", () => Symbol("x")],
  ["boxed number", () => Object(1)],
];
for (const [name, make] of unsupported)
  test(`JS KERNEL-ONLY EXPLICITLY_UNSUPPORTED: ${name}`, () =>
    assert.throws(() => js4y(make(), { plugins: [] }), /unsupported JavaScript/));
test("JS SEMANTICALLY_EQUIVALENT: null-prototype dictionary", () => {
  const x = Object.assign(Object.create(null), { name: "x" });
  const result = y4js(js4y(x));
  assert.deepEqual(result, { name: "x" });
  assert.equal(Object.getPrototypeOf(result), Object.prototype);
});
test("strict JSON does not invoke toJSON", () => {
  let calls = 0;
  assert.throws(
    () =>
      json4y({
        toJSON() {
          calls++;
          return 1;
        },
      } as never),
    /finite JSON/,
  );
  assert.equal(calls, 0);
});
