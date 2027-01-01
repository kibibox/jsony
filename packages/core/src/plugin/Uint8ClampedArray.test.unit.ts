// FILE: packages/core/src/plugin/Uint8ClampedArray.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONYNode, js4y, json4y, validateJSONY, y4js } from "../index.ts";
import { Uint8ClampedArrayPlugin } from "./Uint8ClampedArray.ts";

const make = () => new Uint8ClampedArray([1, 2]);
const wire = (value: JSONYNode): JSONYNode => JSON.parse(JSON.stringify(value));
function round(value: unknown): unknown {
  return y4js(wire(js4y(value)));
}
test("Uint8ClampedArray: wire restoration exact constructor and representation", () => {
  const input = make(),
    result = round(input);
  assert.equal(Object.getPrototypeOf(result), Uint8ClampedArray.prototype);
  assert.deepEqual(js4y(result), js4y(input));
});
test("Uint8ClampedArray: shared identity across object/array branches", () => {
  const value = make();
  const result = round({ left: [value], right: value }) as { left: unknown[]; right: unknown };
  assert.equal(result.left[0], result.right);
});
test("Uint8ClampedArray: explicit empty plugins disables conversion and restoration", () => {
  assert.throws(() => js4y(make(), { plugins: [] }), /unsupported/);
  assert.throws(() => y4js(js4y(make()), { plugins: [] }), /restoration plugin/);
});
test("Uint8ClampedArray: deterministic output does not mutate source", () => {
  const value = make(),
    before = js4y(value);
  assert.deepEqual(js4y(value), before);
  round(value);
  assert.deepEqual(js4y(value), before);
});
test("Uint8ClampedArray: conversion collisions are never first-match wins", () => {
  assert.throws(
    () => js4y(make(), { plugins: [Uint8ClampedArrayPlugin, Uint8ClampedArrayPlugin] }),
    /ambiguous/,
  );
});
test("Uint8ClampedArray: restoration ownership must be unique", () => {
  assert.throws(
    () => y4js(js4y(make()), { plugins: [Uint8ClampedArrayPlugin, Uint8ClampedArrayPlugin] }),
    /ambiguous/,
  );
});
test("Uint8ClampedArray: unexpected and missing representation fields reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  node.extra = json4y(1);
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
  delete node.extra;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  delete node[key];
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
});
test("Uint8ClampedArray: malformed canonical output and unknown semantic identity reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  node[key] = 42;
  assert.throws(() => validateJSONY(node), TypeError);
  const other = wire(js4y(make()));
  (other.$m as Record<string, unknown>).plugin = "jsony:js:unknown:1";
  assert.throws(() => y4js(other), /restoration plugin/);
});
test("Uint8ClampedArray: extra consumer metadata does not alter native semantics", () => {
  const node = wire(js4y(make()));
  (node.$m as Record<string, unknown>).consumer = { labels: ["x"] };
  assert.deepEqual(js4y(y4js(node)), js4y(make()));
});

test("Uint8ClampedArray: sliced views preserve offsets, bytes and shared backing buffer", () => {
  const width = Uint8ClampedArray.BYTES_PER_ELEMENT,
    buffer = new ArrayBuffer(width * 8);
  new Uint8Array(buffer).forEach((_, i, a) => {
    a[i] = (i * 17) % 256;
  });
  const a = new Uint8ClampedArray(buffer, width * 2, 3),
    b = new Uint8ClampedArray(buffer, width, 2);
  const result = round({ buffer, a, b, again: a }) as {
    buffer: ArrayBuffer;
    a: Uint8ClampedArray;
    b: Uint8ClampedArray;
    again: Uint8ClampedArray;
  };
  assert.equal(result.a.buffer, result.buffer);
  assert.equal(result.b.buffer, result.buffer);
  assert.equal(result.a, result.again);
  assert.equal(result.a.byteOffset, width * 2);
  assert.equal(result.a.length, 3);
  assert.deepEqual(new Uint8Array(result.buffer), new Uint8Array(buffer));
  new Uint8Array(result.buffer)[0] = 255;
  assert.equal(new Uint8Array(buffer)[0], 0);
});
test("Uint8ClampedArray: empty and end-of-buffer view", () => {
  const buffer = new ArrayBuffer(Uint8ClampedArray.BYTES_PER_ELEMENT * 4);
  const v = new Uint8ClampedArray(buffer, buffer.byteLength, 0);
  const result = round(v) as Uint8ClampedArray;
  assert.equal(result.byteLength, 0);
  assert.equal(result.byteOffset, buffer.byteLength);
});
test("Uint8ClampedArray: invalid offsets, lengths and buffer representation reject", () => {
  for (const [field, value] of [
    ["byteOffset", -1],
    ["byteOffset", 0.5],
    ["byteOffset", 100000],
    ["length", -1],
    ["length", 100000],
    ["buffer", "not-a-buffer"],
  ] as const) {
    const node = wire(js4y(make())) as unknown as Record<string, unknown>;
    node[field] = json4y(value);
    assert.throws(() => y4js(node as unknown as JSONYNode));
  }
});
test("Uint8ClampedArray: subclass and custom properties are not erased", () => {
  class Child extends Uint8ClampedArray {}
  assert.equal(Uint8ClampedArrayPlugin.accepts(new Child(new ArrayBuffer(8))), false);
  const v = make();
  Object.assign(v, { extra: 1 });
  assert.throws(() => js4y(v), /custom/);
});
test("Uint8ClampedArray: shared storage snapshot preserves backing-buffer identity", () => {
  const buffer = new SharedArrayBuffer(Uint8ClampedArray.BYTES_PER_ELEMENT * 4),
    a = new Uint8ClampedArray(buffer, 0, 2),
    b = new Uint8ClampedArray(buffer, Uint8ClampedArray.BYTES_PER_ELEMENT, 2);
  const result = round([a, b]) as Uint8ClampedArray[];
  assert.ok((result[0] ?? assert.fail("missing first view")).buffer instanceof SharedArrayBuffer);
  assert.equal(
    (result[0] ?? assert.fail("missing first view")).buffer,
    (result[1] ?? assert.fail("missing second view")).buffer,
  );
  assert.notEqual((result[0] ?? assert.fail("missing first view")).buffer, buffer);
});
test("Uint8ClampedArray: native integer conversion boundaries preserved", () => {
  const input = new Uint8ClampedArray([
    -Infinity,
    -65537,
    -129,
    -1,
    -0,
    0,
    127,
    128,
    255,
    256,
    65535,
    2 ** 32 - 1,
    Infinity,
    NaN,
  ]);
  assert.deepEqual(round(input), input);
});
