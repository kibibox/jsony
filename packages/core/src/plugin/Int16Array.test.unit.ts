// FILE: packages/core/src/plugin/Int16Array.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONYNode, js4y, json4y, validateJSONY, y4js } from "../index.ts";
import { Int16ArrayPlugin } from "./Int16Array.ts";

const make = () => new Int16Array([1, 2]);
const wire = (value: JSONYNode): JSONYNode => JSON.parse(JSON.stringify(value));
function round(value: unknown): unknown {
  return y4js(wire(js4y(value)));
}
test("Int16Array: wire restoration exact constructor and representation", () => {
  const input = make(),
    result = round(input);
  assert.equal(Object.getPrototypeOf(result), Int16Array.prototype);
  assert.deepEqual(js4y(result), js4y(input));
});
test("Int16Array: shared identity across object/array branches", () => {
  const value = make();
  const result = round({ left: [value], right: value }) as { left: unknown[]; right: unknown };
  assert.equal(result.left[0], result.right);
});
test("Int16Array: explicit empty plugins disables conversion and restoration", () => {
  assert.throws(() => js4y(make(), { plugins: [] }), /unsupported/);
  assert.throws(() => y4js(js4y(make()), { plugins: [] }), /restoration plugin/);
});
test("Int16Array: deterministic output does not mutate source", () => {
  const value = make(),
    before = js4y(value);
  assert.deepEqual(js4y(value), before);
  round(value);
  assert.deepEqual(js4y(value), before);
});
test("Int16Array: conversion collisions are never first-match wins", () => {
  assert.throws(() => js4y(make(), { plugins: [Int16ArrayPlugin, Int16ArrayPlugin] }), /ambiguous/);
});
test("Int16Array: restoration ownership must be unique", () => {
  assert.throws(() => y4js(js4y(make()), { plugins: [Int16ArrayPlugin, Int16ArrayPlugin] }), /ambiguous/);
});
test("Int16Array: unexpected and missing representation fields reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  node.extra = json4y(1);
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
  delete node.extra;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  delete node[key];
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
});
test("Int16Array: malformed canonical output and unknown semantic identity reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  node[key] = 42;
  assert.throws(() => validateJSONY(node), TypeError);
  const other = wire(js4y(make()));
  (other.$m as Record<string, unknown>).plugin = "jsony:js:unknown:1";
  assert.throws(() => y4js(other), /restoration plugin/);
});
test("Int16Array: extra consumer metadata does not alter native semantics", () => {
  const node = wire(js4y(make()));
  (node.$m as Record<string, unknown>).consumer = { labels: ["x"] };
  assert.deepEqual(js4y(y4js(node)), js4y(make()));
});

test("Int16Array: sliced views preserve offsets, bytes and shared backing buffer", () => {
  const width = Int16Array.BYTES_PER_ELEMENT,
    buffer = new ArrayBuffer(width * 8);
  new Uint8Array(buffer).forEach((_, i, a) => {
    a[i] = (i * 17) % 256;
  });
  const a = new Int16Array(buffer, width * 2, 3),
    b = new Int16Array(buffer, width, 2);
  const result = round({ buffer, a, b, again: a }) as {
    buffer: ArrayBuffer;
    a: Int16Array;
    b: Int16Array;
    again: Int16Array;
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
test("Int16Array: empty and end-of-buffer view", () => {
  const buffer = new ArrayBuffer(Int16Array.BYTES_PER_ELEMENT * 4);
  const v = new Int16Array(buffer, buffer.byteLength, 0);
  const result = round(v) as Int16Array;
  assert.equal(result.byteLength, 0);
  assert.equal(result.byteOffset, buffer.byteLength);
});
test("Int16Array: invalid offsets, lengths and buffer representation reject", () => {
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
test("Int16Array: subclass and custom properties are not erased", () => {
  class Child extends Int16Array {}
  assert.equal(Int16ArrayPlugin.accepts(new Child(new ArrayBuffer(8))), false);
  const v = make();
  Object.assign(v, { extra: 1 });
  assert.throws(() => js4y(v), /custom/);
});
test("Int16Array: shared storage snapshot preserves backing-buffer identity", () => {
  const buffer = new SharedArrayBuffer(Int16Array.BYTES_PER_ELEMENT * 4),
    a = new Int16Array(buffer, 0, 2),
    b = new Int16Array(buffer, Int16Array.BYTES_PER_ELEMENT, 2);
  const result = round([a, b]) as Int16Array[];
  assert.ok((result[0] ?? assert.fail("missing first view")).buffer instanceof SharedArrayBuffer);
  assert.equal(
    (result[0] ?? assert.fail("missing first view")).buffer,
    (result[1] ?? assert.fail("missing second view")).buffer,
  );
  assert.notEqual((result[0] ?? assert.fail("missing first view")).buffer, buffer);
});
test("Int16Array: native integer conversion boundaries preserved", () => {
  const input = new Int16Array([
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

test("Int16Array: mismatched native byte order rejects rather than changing values", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  node.byteOrder = json4y(new Uint8Array(new Uint16Array([1]).buffer)[0] === 1 ? "big" : "little");
  assert.throws(() => y4js(node as unknown as JSONYNode), /byte order/);
});
