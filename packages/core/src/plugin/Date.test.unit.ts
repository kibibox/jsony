// FILE: packages/core/src/plugin/Date.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONYNode, js4y, json4y, validateJSONY, y4js } from "../index.ts";
import { DatePlugin } from "./Date.ts";

const make = () => new Date(123456789);
const wire = (value: JSONYNode): JSONYNode => JSON.parse(JSON.stringify(value));
function round(value: unknown): unknown {
  return y4js(wire(js4y(value)));
}
test("Date: wire restoration exact constructor and representation", () => {
  const input = make(),
    result = round(input);
  assert.equal(Object.getPrototypeOf(result), Date.prototype);
  assert.deepEqual(js4y(result), js4y(input));
});
test("Date: shared identity across object/array branches", () => {
  const value = make();
  const result = round({ left: [value], right: value }) as { left: unknown[]; right: unknown };
  assert.equal(result.left[0], result.right);
});
test("Date: explicit empty plugins disables conversion and restoration", () => {
  assert.throws(() => js4y(make(), { plugins: [] }), /unsupported/);
  assert.throws(() => y4js(js4y(make()), { plugins: [] }), /restoration plugin/);
});
test("Date: deterministic output does not mutate source", () => {
  const value = make(),
    before = js4y(value);
  assert.deepEqual(js4y(value), before);
  round(value);
  assert.deepEqual(js4y(value), before);
});
test("Date: conversion collisions are never first-match wins", () => {
  assert.throws(() => js4y(make(), { plugins: [DatePlugin, DatePlugin] }), /ambiguous/);
});
test("Date: restoration ownership must be unique", () => {
  assert.throws(() => y4js(js4y(make()), { plugins: [DatePlugin, DatePlugin] }), /ambiguous/);
});
test("Date: unexpected and missing representation fields reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  node.extra = json4y(1);
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
  delete node.extra;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  delete node[key];
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
});
test("Date: malformed canonical output and unknown semantic identity reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  node[key] = 42;
  assert.throws(() => validateJSONY(node), TypeError);
  const other = wire(js4y(make()));
  (other.$m as Record<string, unknown>).plugin = "jsony:js:unknown:1";
  assert.throws(() => y4js(other), /restoration plugin/);
});
test("Date: extra consumer metadata does not alter native semantics", () => {
  const node = wire(js4y(make()));
  (node.$m as Record<string, unknown>).consumer = { labels: ["x"] };
  assert.deepEqual(js4y(y4js(node)), js4y(make()));
});
for (const milliseconds of [0, -1, 1, 123456789, -8640000000000000, 8640000000000000])
  test(`Date: boundary ${milliseconds}`, () => {
    const result = round(new Date(milliseconds)) as Date;
    assert.equal(result.getTime(), milliseconds);
    assert.equal(result.toISOString(), new Date(milliseconds).toISOString());
  });
test("Date: invalid dates and subclass semantics reject", () => {
  assert.throws(() => js4y(new Date(NaN)), /invalid Date/);
  class Child extends Date {}
  assert.throws(() => js4y(new Child()), /unsupported/);
});
test("Date: malformed milliseconds reject", () => {
  for (const value of ["0", 0.5, 8640000000000001, null]) {
    const node = wire(js4y(make())) as unknown as Record<string, unknown>;
    node.milliseconds = json4y(value);
    assert.throws(() => y4js(node as unknown as JSONYNode), TypeError);
  }
});
