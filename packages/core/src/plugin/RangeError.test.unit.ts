// FILE: packages/core/src/plugin/RangeError.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONYNode, js4y, json4y, validateJSONY, y4js } from "../index.ts";
import { RangeErrorPlugin } from "./RangeError.ts";

const make = () => new RangeError("message");
const wire = (value: JSONYNode): JSONYNode => JSON.parse(JSON.stringify(value));
function round(value: unknown): unknown {
  return y4js(wire(js4y(value)));
}
test("RangeError: wire restoration exact constructor and representation", () => {
  const input = make(),
    result = round(input);
  assert.equal(Object.getPrototypeOf(result), RangeError.prototype);
  assert.deepEqual(js4y(result), js4y(input));
});
test("RangeError: shared identity across object/array branches", () => {
  const value = make();
  const result = round({ left: [value], right: value }) as { left: unknown[]; right: unknown };
  assert.equal(result.left[0], result.right);
});
test("RangeError: explicit empty plugins disables conversion and restoration", () => {
  assert.throws(() => js4y(make(), { plugins: [] }), /unsupported/);
  assert.throws(() => y4js(js4y(make()), { plugins: [] }), /restoration plugin/);
});
test("RangeError: deterministic output does not mutate source", () => {
  const value = make(),
    before = js4y(value);
  assert.deepEqual(js4y(value), before);
  round(value);
  assert.deepEqual(js4y(value), before);
});
test("RangeError: conversion collisions are never first-match wins", () => {
  assert.throws(() => js4y(make(), { plugins: [RangeErrorPlugin, RangeErrorPlugin] }), /ambiguous/);
});
test("RangeError: restoration ownership must be unique", () => {
  assert.throws(() => y4js(js4y(make()), { plugins: [RangeErrorPlugin, RangeErrorPlugin] }), /ambiguous/);
});
test("RangeError: unexpected and missing representation fields reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  node.extra = json4y(1);
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
  delete node.extra;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  delete node[key];
  assert.throws(() => y4js(node as unknown as JSONYNode), /fields/);
});
test("RangeError: malformed canonical output and unknown semantic identity reject", () => {
  const node = wire(js4y(make())) as unknown as Record<string, unknown>;
  const key = Object.keys(node).find((k) => k !== "$m");
  assert.ok(key);
  node[key] = 42;
  assert.throws(() => validateJSONY(node), TypeError);
  const other = wire(js4y(make()));
  (other.$m as Record<string, unknown>).plugin = "jsony:js:unknown:1";
  assert.throws(() => y4js(other), /restoration plugin/);
});
test("RangeError: extra consumer metadata does not alter native semantics", () => {
  const node = wire(js4y(make()));
  (node.$m as Record<string, unknown>).consumer = { labels: ["x"] };
  assert.deepEqual(js4y(y4js(node)), js4y(make()));
});

test("RangeError: cause can point to error and plain owner", () => {
  const value = new RangeError("x"),
    owner = { value };
  Object.defineProperty(value, "cause", { value: owner });
  const result = round(owner) as typeof owner;
  assert.equal((result.value.cause as typeof owner).value, result.value);
});
test("RangeError: name and enumerable details preserved, stack deliberately omitted", () => {
  const value = make();
  value.name = "application-name";
  Object.assign(value, { code: 42, details: { x: 1 } });
  const result = round(value) as RangeError & { code: number };
  assert.equal(result.name, "application-name");
  assert.equal(result.code, 42);
  assert.equal(Object.hasOwn(result, "stack"), false);
  assert.equal(Object.hasOwn(result, "cause"), false);
});
test("RangeError: custom getters are not invoked", () => {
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
test("RangeError: malformed message and flags reject", () => {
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
test("RangeError: symbol details are explicitly unsupported", () => {
  const value = make();
  Object.assign(value, { [Symbol("detail")]: 1 });
  assert.throws(() => js4y(value), /data properties/);
});
