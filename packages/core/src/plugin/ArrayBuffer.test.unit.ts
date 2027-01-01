// FILE: packages/core/src/plugin/ArrayBuffer.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONYNode, js4y, json4y, validateJSONY, y4js } from "../index.ts";
import { ArrayBufferPlugin } from "./ArrayBuffer.ts";

const make = () => new Uint8Array([0, 127, 255]).buffer;
const wire = (value: JSONYNode): JSONYNode => JSON.parse(JSON.stringify(value));
function round(value: unknown): unknown {
  return y4js(wire(js4y(value)));
}
test("ArrayBuffer: wire restoration exact constructor and representation", () => {
  const input = make(),
    result = round(input);
  assert.equal(Object.getPrototypeOf(result), ArrayBuffer.prototype);
  assert.deepEqual(js4y(result), js4y(input));
});
test("ArrayBuffer: shared identity across object/array branches", () => {
  const value = make();
  const result = round({ left: [value], right: value }) as { left: unknown[]; right: unknown };
  assert.equal(result.left[0], result.right);
});
test("ArrayBuffer: explicit empty plugins disables conversion and restoration", () => {
  assert.throws(() => js4y(make(), { plugins: [] }), /unsupported/);
  assert.throws(() => y4js(js4y(make()), { plugins: [] }), /restoration plugin/);
});
test("ArrayBuffer: deterministic output does not mutate source", () => {
  const value = make(),
    before = js4y(value);
  assert.deepEqual(js4y(value), before);
  round(value);
  assert.deepEqual(js4y(value), before);
});
test("ArrayBuffer: conversion collisions are never first-match wins", () => {
  assert.throws(() => js4y(make(), { plugins: [ArrayBufferPlugin, ArrayBufferPlugin] }), /ambiguous/);
});
test("ArrayBuffer: restoration ownership must be unique", () => {
  assert.throws(() => y4js(js4y(make()), { plugins: [ArrayBufferPlugin, ArrayBufferPlugin] }), /ambiguous/);
});
test("ArrayBuffer: unexpected and missing representation fields reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  node.extra = json4y(1);
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
  delete node.extra;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  delete node[key];
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
});
test("ArrayBuffer: malformed canonical output and unknown semantic identity reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  node[key] = 42;
  assert.throws(() => validateJSONY(node), TypeError);
  const other = wire(js4y(make()));
  (other.$m as Record<string, unknown>).plugin = "jsony:js:unknown:1";
  assert.throws(() => y4js(other), /restoration plugin/);
});
test("ArrayBuffer: extra consumer metadata does not alter native semantics", () => {
  const node = wire(js4y(make()));
  (node.$m as Record<string, unknown>).consumer = { labels: ["x"] };
  assert.deepEqual(js4y(y4js(node)), js4y(make()));
});

for (const length of [0, 1, 256, 4096])
  test(`ArrayBuffer: exact bytes length=${length}`, () => {
    const buffer = new ArrayBuffer(length);
    const bytes = new Uint8Array(buffer);
    bytes.forEach((_, i) => {
      bytes[i] = i % 256;
    });
    const result = round(buffer) as ArrayBuffer;
    assert.deepEqual(new Uint8Array(result), bytes);
    assert.notEqual(result, buffer);
  });
test("ArrayBuffer: byte payload rejects coercion and overflow", () => {
  for (const value of [[-1], [256], [1.5], ["1"], null]) {
    const node = wire(js4y(make())) as unknown as Record<string, unknown>;
    node.bytes = json4y(value);
    assert.throws(() => y4js(node as unknown as JSONYNode), TypeError);
  }
});
test("ArrayBuffer: detached and resizable storage reject", () => {
  const buffer = new ArrayBuffer(4);
  structuredClone(buffer, { transfer: [buffer] });
  assert.throws(() => js4y(buffer), TypeError);
  const resizable = Reflect.construct(ArrayBuffer, [4, { maxByteLength: 8 }]) as ArrayBuffer;
  assert.throws(() => js4y(resizable), /resizable/);
});
