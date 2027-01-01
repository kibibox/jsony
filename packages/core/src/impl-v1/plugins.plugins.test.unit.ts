// FILE: packages/core/src/impl-v1/plugins.plugins.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONYNode, type JSONYPlugin, js4y, json4y, withJSONYMeta, y4js } from "../index.ts";

class Value {}
const plugin: JSONYPlugin = {
  name: "value",
  accepts: (v) => v instanceof Value,
  toJSONY: () => json4y("accepted"),
};
test("plugins: zero candidates", () => assert.throws(() => js4y(new Value()), /unsupported/));
test("plugins: one candidate", () =>
  assert.equal(y4js(js4y(new Value(), { plugins: [plugin] })), "accepted"));
test("plugins: decline then accept preserves order", () => {
  const calls: string[] = [];
  const a = {
    ...plugin,
    accepts: () => {
      calls.push("a");
      return false;
    },
  };
  const b = {
    ...plugin,
    accepts: () => {
      calls.push("b");
      return true;
    },
  };
  js4y(new Value(), { plugins: [a, b] });
  assert.deepEqual(calls, ["a", "b"]);
});
test("plugins: all candidates checked before conversion", () => {
  let calls = 0;
  const a = {
    ...plugin,
    toJSONY: () => {
      calls++;
      return json4y(1);
    },
  };
  assert.throws(() => js4y(new Value(), { plugins: [a, plugin] }), /ambiguous/);
  assert.equal(calls, 0);
});
test("plugins: accepts exceptions propagate", () => {
  const e = new Error("accepts");
  assert.throws(
    () =>
      js4y(new Value(), {
        plugins: [
          {
            ...plugin,
            accepts: () => {
              throw e;
            },
          },
        ],
      }),
    (v) => v === e,
  );
});
test("plugins: conversion exceptions propagate", () => {
  const e = new Error("convert");
  assert.throws(
    () =>
      js4y(new Value(), {
        plugins: [
          {
            ...plugin,
            toJSONY: () => {
              throw e;
            },
          },
        ],
      }),
    (v) => v === e,
  );
});
test("plugins: malformed output rejects", () =>
  assert.throws(
    () =>
      js4y(new Value(), {
        plugins: [{ ...plugin, toJSONY: () => ({ $m: { type: "custom" } }) as unknown as JSONYNode }],
      }),
    /structural/,
  ));
test("plugins: primitives cannot be hijacked", () =>
  assert.deepEqual(js4y(1, { plugins: [plugin] }), json4y(1)));
test("plugins: plain containers cannot be hijacked", () =>
  assert.deepEqual(y4js(js4y({ x: 1 }, { plugins: [{ ...plugin, accepts: () => true }] })), { x: 1 }));
test("plugins: aware takes precedence", () =>
  assert.equal(
    y4js(js4y({ toJSONY: () => json4y("aware") }, { plugins: [{ ...plugin, accepts: () => true }] })),
    "aware",
  ));
test("plugins: same key same value is accepted", () => {
  const x = withJSONYMeta(1, { context: { a: 1, b: 2 } });
  assert.deepEqual(withJSONYMeta(x, { context: { b: 2, a: 1 } }).$m.context, { b: 2, a: 1 });
});
for (const [name, first, next] of [
  ["consumer", { context: 1 }, { context: 2 }],
  ["exact", { exact: "a" }, { exact: "b" }],
  ["schema", { schema: "v1" }, { schema: "v2" }],
] as const)
  test(`plugins: incompatible ${name} collision`, () =>
    assert.throws(() => withJSONYMeta(withJSONYMeta(1, first), next), /conflict/));
test("plugins: core overwrite rejects", () =>
  assert.throws(() => withJSONYMeta(1, { type: "string" }), /conflict/));
