// FILE: packages/core/src/plugin/Map.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONYNode, js4y, json4y, validateJSONY, y4js } from "../index.ts";
import { MapPlugin } from "./Map.ts";

const make = () => new Map([["key", { n: 1 }]]);
const wire = (value: JSONYNode): JSONYNode => JSON.parse(JSON.stringify(value));
function round(value: unknown): unknown {
  return y4js(wire(js4y(value)));
}
test("Map: wire restoration exact constructor and representation", () => {
  const input = make(),
    result = round(input);
  assert.equal(Object.getPrototypeOf(result), Map.prototype);
  assert.deepEqual(js4y(result), js4y(input));
});
test("Map: shared identity across object/array branches", () => {
  const value = make();
  const result = round({ left: [value], right: value }) as { left: unknown[]; right: unknown };
  assert.equal(result.left[0], result.right);
});
test("Map: explicit empty plugins disables conversion and restoration", () => {
  assert.throws(() => js4y(make(), { plugins: [] }), /unsupported/);
  assert.throws(() => y4js(js4y(make()), { plugins: [] }), /restoration plugin/);
});
test("Map: deterministic output does not mutate source", () => {
  const value = make(),
    before = js4y(value);
  assert.deepEqual(js4y(value), before);
  round(value);
  assert.deepEqual(js4y(value), before);
});
test("Map: conversion collisions are never first-match wins", () => {
  assert.throws(() => js4y(make(), { plugins: [MapPlugin, MapPlugin] }), /ambiguous/);
});
test("Map: restoration ownership must be unique", () => {
  assert.throws(() => y4js(js4y(make()), { plugins: [MapPlugin, MapPlugin] }), /ambiguous/);
});
test("Map: unexpected and missing representation fields reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  node.extra = json4y(1);
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
  delete node.extra;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  delete node[key];
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
});
test("Map: malformed canonical output and unknown semantic identity reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  node[key] = 42;
  assert.throws(() => validateJSONY(node), TypeError);
  const other = wire(js4y(make()));
  (other.$m as Record<string, unknown>).plugin = "jsony:js:unknown:1";
  assert.throws(() => y4js(other), /restoration plugin/);
});
test("Map: extra consumer metadata does not alter native semantics", () => {
  const node = wire(js4y(make()));
  (node.$m as Record<string, unknown>).consumer = { labels: ["x"] };
  assert.deepEqual(js4y(y4js(node)), js4y(make()));
});
test("Map: cycle through plain owner and object keys preserves topology", () => {
  const owner = { map: new Map<unknown, unknown>() };
  const key = { owner };
  owner.map.set(owner, owner.map);
  owner.map.set(key, key);
  const result = round(owner) as typeof owner;
  assert.equal(result.map.get(result), result.map);
  const keys = [...result.map.keys()];
  assert.equal(result.map.get(keys[1]), keys[1]);
});
test("Map: self-key, insertion order, nested Map, NaN and signed zero", () => {
  const value = new Map<unknown, unknown>();
  value.set(value, value);
  value.set(NaN, "nan");
  value.set(-0, "zero");
  value.set("nested", new Map([[1, 2]]));
  const result = round(value) as typeof value;
  assert.equal(result.get(result), result);
  assert.equal(result.get(NaN), "nan");
  assert.equal([...result.keys()][2], 0);
  assert.deepEqual(result.get("nested"), new Map([[1, 2]]));
});
test("Map: malformed and duplicate entries cannot silently collapse", () => {
  for (const entries of [
    null,
    [1],
    [[1]],
    [[1, 2, 3]],
    [
      [1, 2],
      [1, 3],
    ],
  ]) {
    const node = wire(js4y(make())) as unknown as Record<string, unknown>;
    node.entries = json4y(entries);
    assert.throws(() => y4js(node as unknown as JSONYNode), TypeError);
  }
});
test("Map: empty, mixed plugin keys and replacement isolation", () => {
  assert.equal((round(new Map()) as Map<unknown, unknown>).size, 0);
  const key = new Date(0),
    value = new Set([key]);
  const result = round(new Map([[key, value]])) as Map<Date, Set<Date>>;
  const restored = [...result.keys()][0];
  assert.ok(restored);
  assert.ok(restored instanceof Date);
  assert.ok((result.get(restored) ?? assert.fail("missing set")).has(restored));
  assert.notEqual(restored, key);
});
