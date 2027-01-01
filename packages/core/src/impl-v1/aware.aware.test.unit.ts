// FILE: packages/core/src/impl-v1/aware.aware.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONYNode, type JSONYAware, js4y, json4y, withJSONYMeta, y4js } from "../index.ts";
import { wire } from "../test-support.ts";

class Aware implements JSONYAware {
  constructor(readonly output: JSONYNode) {}
  toJSONY() {
    return this.output;
  }
}
for (const value of [null, "x", [1, 2], { name: "x" }])
  test(`aware: canonical ${JSON.stringify(value)}`, () => {
    const y = js4y(new Aware(json4y(value)));
    assert.deepEqual(y4js(wire(y)), value);
  });
test("aware: exact is metadata, not an implicit factory", () => {
  const y = js4y(new Aware(withJSONYMeta(json4y({ name: "x" }), { exact: "class:example" })));
  const r = y4js(y);
  assert.deepEqual(r, { name: "x" });
  assert.equal(Object.getPrototypeOf(r), Object.prototype);
});
test("aware: nested and array representations", () =>
  assert.deepEqual(y4js(js4y({ a: [new Aware(json4y(1))] })), { a: [1] }));
test("aware: self-contained cyclic representation", () => {
  const x: { self?: unknown } = {};
  x.self = x;
  const r = y4js(js4y(new Aware(js4y(x)))) as typeof x;
  assert.equal(r.self, r);
});
test("aware: sibling local ids are rebased", () => {
  const x: { self?: unknown } = {};
  x.self = x;
  const r = y4js(js4y([new Aware(js4y(x)), new Aware(js4y(x))])) as { self: unknown }[];
  assert.equal(r[0]?.self, r[0]);
  assert.equal(r[1]?.self, r[1]);
  assert.notEqual(r[0], r[1]);
});
for (const [name, output] of [
  ["raw", 1],
  ["hybrid", { $m: { type: "object" }, x: 1 }],
  ["reserved", { $m: { type: "object" }, $bad: json4y(1) }],
  ["dangling", { $m: { type: "reference", local: true }, $v: "outside" }],
] as const)
  test(`aware rejects ${name}`, () =>
    assert.throws(() => js4y(new Aware(output as unknown as JSONYNode)), /JSONY/));
test("aware: thrown exceptions propagate", () => {
  const error = new Error("aware failure");
  assert.throws(
    () =>
      js4y({
        toJSONY() {
          throw error;
        },
      }),
    (e) => e === error,
  );
});
test("aware: returning self fails validation", () => {
  const x = {
    toJSONY() {
      return this;
    },
  };
  assert.throws(() => js4y(x), /JSONY/);
});
test("aware: external reference stays external", () => {
  const y = js4y(new Aware({ $m: { type: "reference", exact: "type:blob" }, $v: "store:1" }));
  assert.throws(() => y4js(y), /resolver/);
});
