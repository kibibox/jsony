// FILE: packages/core/src/plugin/URL.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONYNode, js4y, json4y, validateJSONY, y4js } from "../index.ts";
import { URLPlugin } from "./URL.ts";

const make = () => new URL("https://user:pass@xn--bcher-kva.example:8443/a%20b?q=x#fragment");
const wire = (value: JSONYNode): JSONYNode => JSON.parse(JSON.stringify(value));
function round(value: unknown): unknown {
  return y4js(wire(js4y(value)));
}
test("URL: wire restoration exact constructor and representation", () => {
  const input = make(),
    result = round(input);
  assert.equal(Object.getPrototypeOf(result), URL.prototype);
  assert.deepEqual(js4y(result), js4y(input));
});
test("URL: shared identity across object/array branches", () => {
  const value = make();
  const result = round({ left: [value], right: value }) as { left: unknown[]; right: unknown };
  assert.equal(result.left[0], result.right);
});
test("URL: explicit empty plugins disables conversion and restoration", () => {
  assert.throws(() => js4y(make(), { plugins: [] }), /unsupported/);
  assert.throws(() => y4js(js4y(make()), { plugins: [] }), /restoration plugin/);
});
test("URL: deterministic output does not mutate source", () => {
  const value = make(),
    before = js4y(value);
  assert.deepEqual(js4y(value), before);
  round(value);
  assert.deepEqual(js4y(value), before);
});
test("URL: conversion collisions are never first-match wins", () => {
  assert.throws(() => js4y(make(), { plugins: [URLPlugin, URLPlugin] }), /ambiguous/);
});
test("URL: restoration ownership must be unique", () => {
  assert.throws(() => y4js(js4y(make()), { plugins: [URLPlugin, URLPlugin] }), /ambiguous/);
});
test("URL: unexpected and missing representation fields reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  node.extra = json4y(1);
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
  delete node.extra;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  delete node[key];
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
});
test("URL: malformed canonical output and unknown semantic identity reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  node[key] = 42;
  assert.throws(() => validateJSONY(node), TypeError);
  const other = wire(js4y(make()));
  (other.$m as Record<string, unknown>).plugin = "jsony:js:unknown:1";
  assert.throws(() => y4js(other), /restoration plugin/);
});
test("URL: extra consumer metadata does not alter native semantics", () => {
  const node = wire(js4y(make()));
  (node.$m as Record<string, unknown>).consumer = { labels: ["x"] };
  assert.deepEqual(js4y(y4js(node)), js4y(make()));
});
for (const href of [
  "https://bücher.example/a%20b?q=1&q=2#文",
  "http://user:pass@example.test:8080/",
  "file:///tmp/a",
  "data:text/plain,hello",
])
  test(`URL: native serialization ${href}`, () => {
    const value = new URL(href);
    const result = round(value) as URL;
    assert.equal(result.href, value.href);
    assert.equal(result.username, value.username);
    assert.equal(result.hash, value.hash);
  });
test("URL: malformed or noncanonical restoration text rejects", () => {
  for (const href of ["not a URL", "https://example.test", 1]) {
    const node = wire(js4y(make())) as unknown as Record<string, unknown>;
    node.href = json4y(href);
    assert.throws(() => y4js(node as unknown as JSONYNode));
  }
});
