// FILE: packages/core/src/impl-v1/adversarial.regressions.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONYPlugin, js4y, json4y, validateJSONY, withJSONYMeta, y4js } from "../index.ts";
import { wire } from "../test-support.ts";

test("regression: repeated JSONYAware container preserves shared identity", () => {
  class Aware {
    toJSONY() {
      return json4y({ value: 1 });
    }
  }
  const child = new Aware();
  const r = y4js(wire(js4y({ a: child, b: child }))) as { a: unknown; b: unknown };
  assert.equal(r.a, r.b);
});
test("regression: repeated plugin container preserves shared identity", () => {
  class Value {}
  const plugin: JSONYPlugin = {
    name: "container",
    accepts: (v) => v instanceof Value,
    toJSONY: () => json4y([1]),
  };
  const value = new Value();
  const r = y4js(wire(js4y([value, value], { plugins: [plugin] }))) as unknown[];
  assert.equal(r[0], r[1]);
});
test("regression: JSONYAware re-entry fails explicitly and guard releases after failure", () => {
  class Recursive {
    toJSONY() {
      return js4y(this);
    }
  }
  const value = new Recursive();
  assert.throws(() => js4y(value), /recursive extension/);
  assert.throws(() => js4y(value), /recursive extension/);
  value.toJSONY = () => json4y("recovered");
  assert.equal(y4js(js4y(value)), "recovered");
});
test("regression: plugin re-entry fails explicitly", () => {
  const value = new Date(0);
  const plugin: JSONYPlugin = {
    name: "recursive",
    accepts: () => true,
    toJSONY: () => js4y(value, { plugins: [plugin] }),
  };
  assert.throws(() => js4y(value, { plugins: [plugin] }), /recursive extension/);
  assert.equal(
    y4js(js4y(value, { plugins: [{ ...plugin, toJSONY: () => json4y("recovered") }] })),
    "recovered",
  );
});
test("adversarial: prototype keys remain own data across JSON and JS", () => {
  const x = JSON.parse(
    '{"__proto__":{"polluted":true},"constructor":{"prototype":1},"prototype":2,"":3,"文":4}',
  );
  for (const y of [json4y(x), js4y(x)]) {
    const r = y4js(wire(y));
    assert.deepEqual(r, x);
    assert.equal(Object.getPrototypeOf(r), Object.prototype);
    assert.equal(Object.hasOwn({}, "polluted"), false);
  }
});
test("adversarial: metadata cycles and accessors reject", () => {
  const context: { self?: unknown } = {};
  context.self = context;
  assert.throws(() => validateJSONY({ $m: { type: "null", context }, $v: null }), /cyclic JSON/);
  let calls = 0;
  const getter = Object.defineProperty({}, "hidden", {
    enumerable: true,
    get() {
      calls++;
      return 1;
    },
  });
  assert.throws(() => withJSONYMeta(null, { context: getter }), /data properties/);
  assert.equal(calls, 0);
});
test("adversarial: sparse and decorated arrays reject", () => {
  const sparse = new Array(3),
    decorated = Object.assign([1], { extra: 2 });
  for (const value of [sparse, decorated]) assert.throws(() => js4y(value), /sparse|non-index/);
});
test("adversarial: deeply nested malformed path is deterministic", () => {
  const bad = {
    $m: { type: "object" },
    a: { $m: { type: "object" }, b: { $m: { type: "array" }, $a: [{ $m: { type: "boolean" }, $v: "yes" }] } },
  };
  for (let i = 0; i < 2; i++)
    assert.throws(() => validateJSONY(bad), /JSONY \$\.a\.b\.\$a\[0\]: primitive type\/payload mismatch/);
});

test("regression: plugin acceptance re-entry is bounded", () => {
  const value = new Date(0);
  const plugin: JSONYPlugin = {
    name: "recursive accepts",
    accepts: () => {
      js4y(value, { plugins: [plugin] });
      return true;
    },
    toJSONY: () => json4y(1),
  };
  assert.throws(() => js4y(value, { plugins: [plugin] }), /recursive extension/);
});
