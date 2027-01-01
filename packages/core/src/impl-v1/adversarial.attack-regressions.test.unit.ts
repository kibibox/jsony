// FILE: packages/core/src/impl-v1/adversarial.attack-regressions.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import {
  type JSONValue,
  type JSONYNode,
  js4y,
  json4y,
  normalizeJSONY,
  validateJSONY,
  y4js,
  y4json,
} from "../index.ts";

function deep(n: number, canonical = false): unknown {
  let value: unknown = canonical ? json4y(null) : null;
  for (let i = 0; i < n; i++) value = canonical ? { $m: { type: "object" }, child: value } : { child: value };
  return value;
}
for (const [name, operation] of Object.entries({
  json4y: () => json4y(deep(2000) as JSONValue),
  js4y: () => js4y(deep(2000)),
  validate: () => validateJSONY(deep(2000, true)),
  normalize: () => normalizeJSONY(deep(2000, true) as JSONYNode),
  y4json: () => y4json(deep(2000, true) as JSONYNode),
  y4js: () => y4js(deep(2000, true) as JSONYNode),
  metadata: () => validateJSONY({ $m: { type: "null", context: deep(2000) }, $v: null }),
}))
  test(`bounded depth: ${name}`, () =>
    assert.throws(operation, { name: "TypeError", message: /depth limit/ }));

test("fresh-instance aware recursion is bounded and guard releases", () => {
  class Fresh {
    toJSONY(): JSONYNode {
      return js4y(new Fresh());
    }
  }
  assert.throws(() => js4y(new Fresh()), { name: "TypeError", message: /extension.*limit/ });
  assert.deepEqual(y4js(js4y({ ok: true })), { ok: true });
});
test("hook discovery does not execute a class getter", () => {
  let calls = 0;
  class Getter {
    get toJSONY() {
      calls++;
      return () => json4y(null);
    }
  }
  assert.throws(() => js4y(new Getter()), /accessor/);
  assert.equal(calls, 0);
});
// Salvaged canonical-ingress checks; no alternate schema language/expander.
for (const value of [[1], "x", 1]) {
  for (const extra of ["lost", "$meta", "$x"])
    test(`canonical scalar/list rejects discarded ${extra}: ${typeof value}`, () => {
      assert.throws(() => validateJSONY({ ...json4y(value), [extra]: 42 }));
    });
}
test("canonical accessors are rejected without execution", () => {
  let calls = 0;
  const value = {
    $m: { type: "object" },
    get child() {
      calls++;
      return json4y(1);
    },
  };
  assert.throws(() => validateJSONY(value), /data propert/);
  assert.equal(calls, 0);
});
for (const depth of [255, 256])
  test(`depth boundary agrees across entry points at ${depth}`, () => {
    const source = deep(depth) as JSONValue;
    const canonical = deep(depth, true);
    if (depth === 255) {
      assert.deepEqual(y4json(json4y(source)), source);
      assert.deepEqual(y4js(js4y(source)), source);
      validateJSONY(canonical);
    } else {
      assert.throws(() => json4y(source), /depth limit/);
      assert.throws(() => js4y(source), /depth limit/);
      assert.throws(() => validateJSONY(canonical), /depth limit/);
    }
  });
