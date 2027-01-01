// FILE: packages/core/src/plugin/Float64Array.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONYNode, js4y, json4y, validateJSONY, y4js } from "../index.ts";
import { Float64ArrayPlugin } from "./Float64Array.ts";

const make = () => new Float64Array([1, 2]);
const wire = (value: JSONYNode): JSONYNode => JSON.parse(JSON.stringify(value));
function round(value: unknown): unknown {
  return y4js(wire(js4y(value)));
}
test("Float64Array: wire restoration exact constructor and representation", () => {
  const input = make(),
    result = round(input);
  assert.equal(Object.getPrototypeOf(result), Float64Array.prototype);
  assert.deepEqual(js4y(result), js4y(input));
});
test("Float64Array: shared identity across object/array branches", () => {
  const value = make();
  const result = round({ left: [value], right: value }) as { left: unknown[]; right: unknown };
  assert.equal(result.left[0], result.right);
});
test("Float64Array: explicit empty plugins disables conversion and restoration", () => {
  assert.throws(() => js4y(make(), { plugins: [] }), /unsupported/);
  assert.throws(() => y4js(js4y(make()), { plugins: [] }), /restoration plugin/);
});
test("Float64Array: deterministic output does not mutate source", () => {
  const value = make(),
    before = js4y(value);
  assert.deepEqual(js4y(value), before);
  round(value);
  assert.deepEqual(js4y(value), before);
});
test("Float64Array: conversion collisions are never first-match wins", () => {
  assert.throws(() => js4y(make(), { plugins: [Float64ArrayPlugin, Float64ArrayPlugin] }), /ambiguous/);
});
test("Float64Array: restoration ownership must be unique", () => {
  assert.throws(() => y4js(js4y(make()), { plugins: [Float64ArrayPlugin, Float64ArrayPlugin] }), /ambiguous/);
});
test("Float64Array: unexpected and missing representation fields reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  node.extra = json4y(1);
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
  delete node.extra;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  delete node[key];
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
});
test("Float64Array: malformed canonical output and unknown semantic identity reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  node[key] = 42;
  assert.throws(() => validateJSONY(node), TypeError);
  const other = wire(js4y(make()));
  (other.$m as Record<string, unknown>).plugin = "jsony:js:unknown:1";
  assert.throws(() => y4js(other), /restoration plugin/);
});
test("Float64Array: extra consumer metadata does not alter native semantics", () => {
  const node = wire(js4y(make()));
  (node.$m as Record<string, unknown>).consumer = { labels: ["x"] };
  assert.deepEqual(js4y(y4js(node)), js4y(make()));
});

test("Float64Array: sliced views preserve offsets, bytes and shared backing buffer", () => {
  const width = Float64Array.BYTES_PER_ELEMENT,
    buffer = new ArrayBuffer(width * 8);
  new Uint8Array(buffer).forEach((_, i, a) => {
    a[i] = (i * 17) % 256;
  });
  const a = new Float64Array(buffer, width * 2, 3),
    b = new Float64Array(buffer, width, 2);
  const result = round({ buffer, a, b, again: a }) as {
    buffer: ArrayBuffer;
    a: Float64Array;
    b: Float64Array;
    again: Float64Array;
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
test("Float64Array: empty and end-of-buffer view", () => {
  const buffer = new ArrayBuffer(Float64Array.BYTES_PER_ELEMENT * 4);
  const v = new Float64Array(buffer, buffer.byteLength, 0);
  const result = round(v) as Float64Array;
  assert.equal(result.byteLength, 0);
  assert.equal(result.byteOffset, buffer.byteLength);
});
test("Float64Array: invalid offsets, lengths and buffer representation reject", () => {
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
test("Float64Array: subclass and custom properties are not erased", () => {
  class Child extends Float64Array {}
  assert.equal(Float64ArrayPlugin.accepts(new Child(new ArrayBuffer(8))), false);
  const v = make();
  Object.assign(v, { extra: 1 });
  assert.throws(() => js4y(v), /custom/);
});
test("Float64Array: shared storage snapshot preserves backing-buffer identity", () => {
  const buffer = new SharedArrayBuffer(Float64Array.BYTES_PER_ELEMENT * 4),
    a = new Float64Array(buffer, 0, 2),
    b = new Float64Array(buffer, Float64Array.BYTES_PER_ELEMENT, 2);
  const result = round([a, b]) as Float64Array[];
  assert.ok((result[0] ?? assert.fail("missing first view")).buffer instanceof SharedArrayBuffer);
  assert.equal(
    (result[0] ?? assert.fail("missing first view")).buffer,
    (result[1] ?? assert.fail("missing second view")).buffer,
  );
  assert.notEqual((result[0] ?? assert.fail("missing first view")).buffer, buffer);
});
test("Float64Array: NaN, infinity, signed zero and precision survive bytes", () => {
  const input = new Float64Array([NaN, Infinity, -Infinity, -0, 0.1, Number.MIN_VALUE, Number.MAX_VALUE]);
  const result = round(input) as Float64Array;
  for (let i = 0; i < input.length; i++) assert.ok(Object.is(input[i], result[i]));
  assert.deepEqual(new Uint8Array(result.buffer), new Uint8Array(input.buffer));
});

test("Float64Array: mismatched native byte order rejects rather than changing values", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  node.byteOrder = json4y(new Uint8Array(new Uint16Array([1]).buffer)[0] === 1 ? "big" : "little");
  assert.throws(() => y4js(node as unknown as JSONYNode), /byte order/);
});
