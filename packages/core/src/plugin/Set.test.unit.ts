// FILE: packages/core/src/plugin/Set.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONYNode, js4y, json4y, validateJSONY, y4js } from "../index.ts";
import { SetPlugin } from "./Set.ts";

const make = () => new Set([1, "x"]);
const wire = (value: JSONYNode): JSONYNode => JSON.parse(JSON.stringify(value));
function round(value: unknown): unknown {
  return y4js(wire(js4y(value)));
}
test("Set: wire restoration exact constructor and representation", () => {
  const input = make(),
    result = round(input);
  assert.equal(Object.getPrototypeOf(result), Set.prototype);
  assert.deepEqual(js4y(result), js4y(input));
});
test("Set: shared identity across object/array branches", () => {
  const value = make();
  const result = round({ left: [value], right: value }) as { left: unknown[]; right: unknown };
  assert.equal(result.left[0], result.right);
});
test("Set: explicit empty plugins disables conversion and restoration", () => {
  assert.throws(() => js4y(make(), { plugins: [] }), /unsupported/);
  assert.throws(() => y4js(js4y(make()), { plugins: [] }), /restoration plugin/);
});
test("Set: deterministic output does not mutate source", () => {
  const value = make(),
    before = js4y(value);
  assert.deepEqual(js4y(value), before);
  round(value);
  assert.deepEqual(js4y(value), before);
});
test("Set: conversion collisions are never first-match wins", () => {
  assert.throws(() => js4y(make(), { plugins: [SetPlugin, SetPlugin] }), /ambiguous/);
});
test("Set: restoration ownership must be unique", () => {
  assert.throws(() => y4js(js4y(make()), { plugins: [SetPlugin, SetPlugin] }), /ambiguous/);
});
test("Set: unexpected and missing representation fields reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  node.extra = json4y(1);
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
  delete node.extra;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  delete node[key];
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
});
test("Set: malformed canonical output and unknown semantic identity reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  node[key] = 42;
  assert.throws(() => validateJSONY(node), TypeError);
  const other = wire(js4y(make()));
  (other.$m as Record<string, unknown>).plugin = "jsony:js:unknown:1";
  assert.throws(() => y4js(other), /restoration plugin/);
});
test("Set: extra consumer metadata does not alter native semantics", () => {
  const node = wire(js4y(make()));
  (node.$m as Record<string, unknown>).consumer = { labels: ["x"] };
  assert.deepEqual(js4y(y4js(node)), js4y(make()));
});
test("Set: self cycle, insertion order and SameValueZero", () => {
  const value = new Set<unknown>();
  value.add(value);
  value.add(NaN);
  value.add(-0);
  value.add(new Set([1]));
  const result = round(value) as Set<unknown>;
  assert.ok(result.has(result));
  assert.ok(result.has(NaN));
  assert.ok(Object.is([...result][2], 0));
  assert.deepEqual([...result][3], new Set([1]));
});
test("Set: malformed and duplicate elements reject", () => {
  for (const entries of [null, 1, [1, 1]]) {
    const node = wire(js4y(make())) as unknown as Record<string, unknown>;
    node.entries = json4y(entries);
    assert.throws(() => y4js(node as unknown as JSONYNode), TypeError);
  }
});
test("Set: empty and shared plugin members retain identity", () => {
  assert.equal((round(new Set()) as Set<unknown>).size, 0);
  const date = new Date(0);
  const result = round({ date, set: new Set([date]) }) as { date: Date; set: Set<Date> };
  assert.ok(result.set.has(result.date));
});
