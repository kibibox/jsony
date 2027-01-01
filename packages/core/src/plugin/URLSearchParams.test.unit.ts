// FILE: packages/core/src/plugin/URLSearchParams.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONYNode, js4y, json4y, validateJSONY, y4js } from "../index.ts";
import { URLSearchParamsPlugin } from "./URLSearchParams.ts";

const make = () => new URLSearchParams("a=1&a=2&empty=&q=x+y");
const wire = (value: JSONYNode): JSONYNode => JSON.parse(JSON.stringify(value));
function round(value: unknown): unknown {
  return y4js(wire(js4y(value)));
}
test("URLSearchParams: wire restoration exact constructor and representation", () => {
  const input = make(),
    result = round(input);
  assert.equal(Object.getPrototypeOf(result), URLSearchParams.prototype);
  assert.deepEqual(js4y(result), js4y(input));
});
test("URLSearchParams: shared identity across object/array branches", () => {
  const value = make();
  const result = round({ left: [value], right: value }) as { left: unknown[]; right: unknown };
  assert.equal(result.left[0], result.right);
});
test("URLSearchParams: explicit empty plugins disables conversion and restoration", () => {
  assert.throws(() => js4y(make(), { plugins: [] }), /unsupported/);
  assert.throws(() => y4js(js4y(make()), { plugins: [] }), /restoration plugin/);
});
test("URLSearchParams: deterministic output does not mutate source", () => {
  const value = make(),
    before = js4y(value);
  assert.deepEqual(js4y(value), before);
  round(value);
  assert.deepEqual(js4y(value), before);
});
test("URLSearchParams: conversion collisions are never first-match wins", () => {
  assert.throws(() => js4y(make(), { plugins: [URLSearchParamsPlugin, URLSearchParamsPlugin] }), /ambiguous/);
});
test("URLSearchParams: restoration ownership must be unique", () => {
  assert.throws(
    () => y4js(js4y(make()), { plugins: [URLSearchParamsPlugin, URLSearchParamsPlugin] }),
    /ambiguous/,
  );
});
test("URLSearchParams: unexpected and missing representation fields reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  node.extra = json4y(1);
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
  delete node.extra;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  delete node[key];
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
});
test("URLSearchParams: malformed canonical output and unknown semantic identity reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  node[key] = 42;
  assert.throws(() => validateJSONY(node), TypeError);
  const other = wire(js4y(make()));
  (other.$m as Record<string, unknown>).plugin = "jsony:js:unknown:1";
  assert.throws(() => y4js(other), /restoration plugin/);
});
test("URLSearchParams: extra consumer metadata does not alter native semantics", () => {
  const node = wire(js4y(make()));
  (node.$m as Record<string, unknown>).consumer = { labels: ["x"] };
  assert.deepEqual(js4y(y4js(node)), js4y(make()));
});
for (const query of ["", "a=1&a=2&x=", "q=a+b&q=a%20b", "%E6%96%87=%F0%9F%98%80", "=empty-key"])
  test(`URLSearchParams: native entries ${query}`, () => {
    const value = new URLSearchParams(query),
      result = round(value) as URLSearchParams;
    assert.deepEqual([...result.entries()], [...value.entries()]);
  });
test("URLSearchParams: malformed/noncanonical payload rejects", () => {
  for (const query of ["a=%20", 1, null]) {
    const node = wire(js4y(make())) as unknown as Record<string, unknown>;
    node.query = json4y(query);
    assert.throws(() => y4js(node as unknown as JSONYNode));
  }
});
