// FILE: packages/core/src/plugin/TypeError.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONYNode, js4y, json4y, validateJSONY, y4js } from "../index.ts";
import { TypeErrorPlugin } from "./TypeError.ts";

const make = () => new TypeError("message");
const wire = (value: JSONYNode): JSONYNode => JSON.parse(JSON.stringify(value));
function round(value: unknown): unknown {
  return y4js(wire(js4y(value)));
}
test("TypeError: wire restoration exact constructor and representation", () => {
  const input = make(),
    result = round(input);
  assert.equal(Object.getPrototypeOf(result), TypeError.prototype);
  assert.deepEqual(js4y(result), js4y(input));
});
test("TypeError: shared identity across object/array branches", () => {
  const value = make();
  const result = round({ left: [value], right: value }) as { left: unknown[]; right: unknown };
  assert.equal(result.left[0], result.right);
});
test("TypeError: explicit empty plugins disables conversion and restoration", () => {
  assert.throws(() => js4y(make(), { plugins: [] }), /unsupported/);
  assert.throws(() => y4js(js4y(make()), { plugins: [] }), /restoration plugin/);
});
test("TypeError: deterministic output does not mutate source", () => {
  const value = make(),
    before = js4y(value);
  assert.deepEqual(js4y(value), before);
  round(value);
  assert.deepEqual(js4y(value), before);
});
test("TypeError: conversion collisions are never first-match wins", () => {
  assert.throws(() => js4y(make(), { plugins: [TypeErrorPlugin, TypeErrorPlugin] }), /ambiguous/);
});
test("TypeError: restoration ownership must be unique", () => {
  assert.throws(() => y4js(js4y(make()), { plugins: [TypeErrorPlugin, TypeErrorPlugin] }), /ambiguous/);
});
test("TypeError: unexpected and missing representation fields reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  node.extra = json4y(1);
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
  delete node.extra;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  delete node[key];
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
});
test("TypeError: malformed canonical output and unknown semantic identity reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  node[key] = 42;
  assert.throws(() => validateJSONY(node), TypeError);
  const other = wire(js4y(make()));
  (other.$m as Record<string, unknown>).plugin = "jsony:js:unknown:1";
  assert.throws(() => y4js(other), /restoration plugin/);
});
test("TypeError: extra consumer metadata does not alter native semantics", () => {
  const node = wire(js4y(make()));
  (node.$m as Record<string, unknown>).consumer = { labels: ["x"] };
  assert.deepEqual(js4y(y4js(node)), js4y(make()));
});

test("TypeError: cause can point to error and plain owner", () => {
  const value = new TypeError("x"),
    owner = { value };
  Object.defineProperty(value, "cause", { value: owner });
  const result = round(owner) as typeof owner;
  assert.equal((result.value.cause as typeof owner).value, result.value);
});
test("TypeError: name and enumerable details preserved, stack deliberately omitted", () => {
  const value = make();
  value.name = "application-name";
  Object.assign(value, { code: 42, details: { x: 1 } });
  const result = round(value) as TypeError & { code: number };
  assert.equal(result.name, "application-name");
  assert.equal(result.code, 42);
  assert.equal(Object.hasOwn(result, "stack"), false);
  assert.equal(Object.hasOwn(result, "cause"), false);
});
test("TypeError: custom getters are not invoked", () => {
  const value = make();
  let calls = 0;
  Object.defineProperty(value, "danger", {
    enumerable: true,
    get() {
      calls++;
      return 1;
    },
  });
  assert.throws(() => js4y(value), /data properties/);
  assert.equal(calls, 0);
});
test("TypeError: malformed message and flags reject", () => {
  for (const [field, value] of [
    ["message", 1],
    ["name", null],
    ["hasCause", 1],
    ["extras", []],
  ] as const) {
    const node = wire(js4y(make())) as unknown as Record<string, unknown>;
    node[field] = json4y(value);
    assert.throws(() => y4js(node as unknown as JSONYNode), TypeError);
  }
});
test("TypeError: symbol details are explicitly unsupported", () => {
  const value = make();
  Object.assign(value, { [Symbol("detail")]: 1 });
  assert.throws(() => js4y(value), /data properties/);
});
