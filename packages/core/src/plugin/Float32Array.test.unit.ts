// FILE: packages/core/src/plugin/Float32Array.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONYNode, js4y, json4y, validateJSONY, y4js } from "../index.ts";
import { Float32ArrayPlugin } from "./Float32Array.ts";

const make = () => new Float32Array([1, 2]);
const wire = (value: JSONYNode): JSONYNode => JSON.parse(JSON.stringify(value));
function round(value: unknown): unknown {
  return y4js(wire(js4y(value)));
}
test("Float32Array: wire restoration exact constructor and representation", () => {
  const input = make(),
    result = round(input);
  assert.equal(Object.getPrototypeOf(result), Float32Array.prototype);
  assert.deepEqual(js4y(result), js4y(input));
});
test("Float32Array: shared identity across object/array branches", () => {
  const value = make();
  const result = round({ left: [value], right: value }) as { left: unknown[]; right: unknown };
  assert.equal(result.left[0], result.right);
});
test("Float32Array: explicit empty plugins disables conversion and restoration", () => {
  assert.throws(() => js4y(make(), { plugins: [] }), /unsupported/);
  assert.throws(() => y4js(js4y(make()), { plugins: [] }), /restoration plugin/);
});
test("Float32Array: deterministic output does not mutate source", () => {
  const value = make(),
    before = js4y(value);
  assert.deepEqual(js4y(value), before);
  round(value);
  assert.deepEqual(js4y(value), before);
});
test("Float32Array: conversion collisions are never first-match wins", () => {
  assert.throws(() => js4y(make(), { plugins: [Float32ArrayPlugin, Float32ArrayPlugin] }), /ambiguous/);
});
test("Float32Array: restoration ownership must be unique", () => {
  assert.throws(() => y4js(js4y(make()), { plugins: [Float32ArrayPlugin, Float32ArrayPlugin] }), /ambiguous/);
});
test("Float32Array: unexpected and missing representation fields reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  node.extra = json4y(1);
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
  delete node.extra;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  delete node[key];
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
});
test("Float32Array: malformed canonical output and unknown semantic identity reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  node[key] = 42;
  assert.throws(() => validateJSONY(node), TypeError);
  const other = wire(js4y(make()));
  (other.$m as Record<string, unknown>).plugin = "jsony:js:unknown:1";
  assert.throws(() => y4js(other), /restoration plugin/);
});
test("Float32Array: extra consumer metadata does not alter native semantics", () => {
  const node = wire(js4y(make()));
  (node.$m as Record<string, unknown>).consumer = { labels: ["x"] };
  assert.deepEqual(js4y(y4js(node)), js4y(make()));
});

test("Float32Array: sliced views preserve offsets, bytes and shared backing buffer", () => {
  const width = Float32Array.BYTES_PER_ELEMENT,
    buffer = new ArrayBuffer(width * 8);
  new Uint8Array(buffer).forEach((_, i, a) => {
    a[i] = (i * 17) % 256;
  });
  const a = new Float32Array(buffer, width * 2, 3),
    b = new Float32Array(buffer, width, 2);
  const result = round({ buffer, a, b, again: a }) as {
    buffer: ArrayBuffer;
    a: Float32Array;
    b: Float32Array;
    again: Float32Array;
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
test("Float32Array: empty and end-of-buffer view", () => {
  const buffer = new ArrayBuffer(Float32Array.BYTES_PER_ELEMENT * 4);
  const v = new Float32Array(buffer, buffer.byteLength, 0);
  const result = round(v) as Float32Array;
  assert.equal(result.byteLength, 0);
  assert.equal(result.byteOffset, buffer.byteLength);
});
test("Float32Array: invalid offsets, lengths and buffer representation reject", () => {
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
test("Float32Array: subclass and custom properties are not erased", () => {
  class Child extends Float32Array {}
  assert.equal(Float32ArrayPlugin.accepts(new Child(new ArrayBuffer(8))), false);
  const v = make();
  Object.assign(v, { extra: 1 });
  assert.throws(() => js4y(v), /custom/);
});
test("Float32Array: shared storage snapshot preserves backing-buffer identity", () => {
  const buffer = new SharedArrayBuffer(Float32Array.BYTES_PER_ELEMENT * 4),
    a = new Float32Array(buffer, 0, 2),
    b = new Float32Array(buffer, Float32Array.BYTES_PER_ELEMENT, 2);
  const result = round([a, b]) as Float32Array[];
  assert.ok((result[0] ?? assert.fail("missing first view")).buffer instanceof SharedArrayBuffer);
  assert.equal(
    (result[0] ?? assert.fail("missing first view")).buffer,
    (result[1] ?? assert.fail("missing second view")).buffer,
  );
  assert.notEqual((result[0] ?? assert.fail("missing first view")).buffer, buffer);
});
test("Float32Array: NaN, infinity, signed zero and precision survive bytes", () => {
  const input = new Float32Array([NaN, Infinity, -Infinity, -0, 0.1, Number.MIN_VALUE, Number.MAX_VALUE]);
  const result = round(input) as Float32Array;
  for (let i = 0; i < input.length; i++) assert.ok(Object.is(input[i], result[i]));
  assert.deepEqual(new Uint8Array(result.buffer), new Uint8Array(input.buffer));
});

test("Float32Array: mismatched native byte order rejects rather than changing values", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  node.byteOrder = json4y(new Uint8Array(new Uint16Array([1]).buffer)[0] === 1 ? "big" : "little");
  assert.throws(() => y4js(node as unknown as JSONYNode), /byte order/);
});
