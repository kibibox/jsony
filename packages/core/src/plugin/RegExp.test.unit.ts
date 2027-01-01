// FILE: packages/core/src/plugin/RegExp.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONYNode, js4y, json4y, validateJSONY, y4js } from "../index.ts";
import { RegExpPlugin } from "./RegExp.ts";

const make = () => /a\/b/giu;
const wire = (value: JSONYNode): JSONYNode => JSON.parse(JSON.stringify(value));
function round(value: unknown): unknown {
  return y4js(wire(js4y(value)));
}
test("RegExp: wire restoration exact constructor and representation", () => {
  const input = make(),
    result = round(input);
  assert.equal(Object.getPrototypeOf(result), RegExp.prototype);
  assert.deepEqual(js4y(result), js4y(input));
});
test("RegExp: shared identity across object/array branches", () => {
  const value = make();
  const result = round({ left: [value], right: value }) as { left: unknown[]; right: unknown };
  assert.equal(result.left[0], result.right);
});
test("RegExp: explicit empty plugins disables conversion and restoration", () => {
  assert.throws(() => js4y(make(), { plugins: [] }), /unsupported/);
  assert.throws(() => y4js(js4y(make()), { plugins: [] }), /restoration plugin/);
});
test("RegExp: deterministic output does not mutate source", () => {
  const value = make(),
    before = js4y(value);
  assert.deepEqual(js4y(value), before);
  round(value);
  assert.deepEqual(js4y(value), before);
});
test("RegExp: conversion collisions are never first-match wins", () => {
  assert.throws(() => js4y(make(), { plugins: [RegExpPlugin, RegExpPlugin] }), /ambiguous/);
});
test("RegExp: restoration ownership must be unique", () => {
  assert.throws(() => y4js(js4y(make()), { plugins: [RegExpPlugin, RegExpPlugin] }), /ambiguous/);
});
test("RegExp: unexpected and missing representation fields reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  node.extra = json4y(1);
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
  delete node.extra;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  delete node[key];
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
});
test("RegExp: malformed canonical output and unknown semantic identity reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  node[key] = 42;
  assert.throws(() => validateJSONY(node), TypeError);
  const other = wire(js4y(make()));
  (other.$m as Record<string, unknown>).plugin = "jsony:js:unknown:1";
  assert.throws(() => y4js(other), /restoration plugin/);
});
test("RegExp: extra consumer metadata does not alter native semantics", () => {
  const node = wire(js4y(make()));
  (node.$m as Record<string, unknown>).consumer = { labels: ["x"] };
  assert.deepEqual(js4y(y4js(node)), js4y(make()));
});
for (const [source, flags] of [
  ["", ""],
  ["^文+😀$", "u"],
  ["a\\/b", "giy"],
  [".", "dms"],
  ["[[a-z]&&[^aeiou]]", "v"],
])
  test(`RegExp: source=${source} flags=${flags}`, () => {
    const value = new RegExp(source ?? assert.fail("missing pattern"), flags);
    value.lastIndex = 17;
    const result = round(value) as RegExp;
    assert.equal(result.source, value.source);
    assert.equal(result.flags, value.flags);
    assert.equal(result.lastIndex, 17);
  });
test("RegExp: invalid syntax, flags and lastIndex reject without execution", () => {
  for (const [field, value] of [
    ["source", "["],
    ["flags", "gg"],
    ["flags", "uv"],
    ["lastIndex", -1],
    ["lastIndex", 0.5],
  ]) {
    const node = wire(js4y(make())) as unknown as Record<string, unknown>;
    node[field as string] = json4y(value ?? assert.fail("missing mutation value"));
    assert.throws(() => y4js(node as unknown as JSONYNode));
  }
  const value = /a/g;
  value.lastIndex = -1;
  assert.throws(() => js4y(value), /lastIndex/);
});
