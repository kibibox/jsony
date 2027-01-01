// FILE: packages/core/src/impl-v1/plugins.attack.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import {
  type JSONYNode,
  type JSONYPlugin,
  js4y,
  json4y,
  validateJSONY,
  withJSONYMeta,
  y4js,
} from "../index.ts";

class Value {}
for (const stage of ["accepts", "toJSONY"])
  test(`fresh plugin recursion at ${stage} is bounded`, () => {
    const plugin: JSONYPlugin = { name: "recursive", accepts: () => true, toJSONY: () => json4y(null) };
    if (stage === "accepts")
      plugin.accepts = () => {
        js4y(new Value(), { plugins: [plugin] });
        return true;
      };
    else plugin.toJSONY = () => js4y(new Value(), { plugins: [plugin] });
    assert.throws(() => js4y(new Value(), { plugins: [plugin] }), /extension.*limit/);
    assert.deepEqual(
      y4js(
        js4y(new Value(), {
          plugins: [{ name: "valid", accepts: () => true, toJSONY: () => json4y({ ok: true }) }],
        }),
      ),
      { ok: true },
    );
  });
for (const mode of ["aware", "plugin"] as const)
  test(`mutual extension re-entry: ${mode}`, () => {
    class A {
      toJSONY(): JSONYNode {
        return js4y(b);
      }
    }
    class B {
      toJSONY(): JSONYNode {
        return js4y(a);
      }
    }
    const a = new A(),
      b = new B();
    if (mode === "aware") assert.throws(() => js4y(a), /recursive/);
    else {
      const x = new Value(),
        y = new Value();
      const plugin: JSONYPlugin = {
        name: "mutual",
        accepts: () => true,
        toJSONY: (v) => js4y(v === x ? y : x, { plugins: [plugin] }),
      };
      assert.throws(() => js4y(x, { plugins: [plugin] }), /recursive/);
    }
  });
test("aware container containing its original instance rejects re-entry", () => {
  class A {
    toJSONY(): JSONYNode {
      return js4y({ self: this });
    }
  }
  assert.throws(() => js4y(new A()), /recursive/);
});
for (const [name, output] of Object.entries({
  raw: { n: 1 },
  hybrid: { $m: { type: "object" }, n: 1 },
  reserved: { $m: { type: "object" }, $meta: json4y(null) },
  marker: { $m: { type: "number", jsNumber: true }, $v: 1 },
  dangling: { $m: { type: "reference", local: true }, $v: "missing" },
})) {
  for (const mode of ["aware", "plugin"])
    test(`extension validation cannot bypass ${name}: ${mode}`, () => {
      class A {
        toJSONY() {
          return output as JSONYNode;
        }
      }
      const operation = () =>
        js4y(mode === "aware" ? new A() : new Value(), {
          plugins: [{ name: "invalid", accepts: () => true, toJSONY: () => output as JSONYNode }],
        });
      assert.throws(operation, TypeError);
    });
}
for (const count of [2, 8, 32])
  test(`plugin dispatch ${count} predicates, all claims checked before conversion`, () => {
    const calls: number[] = [];
    const plugins = Array.from(
      { length: count },
      (_, i): JSONYPlugin => ({
        name: `p${i}`,
        accepts: () => {
          calls.push(i);
          return i === 0 || i === count - 1;
        },
        toJSONY: () => {
          assert.fail("ambiguous output must not run");
        },
      }),
    );
    for (let run = 0; run < 3; run++) {
      calls.length = 0;
      assert.throws(() => js4y(new Value(), { plugins }), /ambiguous/);
      assert.deepEqual(
        calls,
        Array.from({ length: count }, (_, i) => i),
      );
    }
  });
test("extension metadata aliasing is shallow and non-mutating during conversion", () => {
  const metadata = { tags: ["a"] };
  const output = withJSONYMeta(json4y({ child: 1 }), { consumer: metadata });
  class A {
    toJSONY() {
      return output;
    }
  }
  const before = JSON.stringify(output);
  const result = js4y(new A());
  validateJSONY(result);
  assert.equal(JSON.stringify(output), before);
  assert.notEqual(result, output);
  assert.notEqual(result.$m, output.$m);
  // Readonly documents are not deep-cloned; no snapshot isolation is promised.
  assert.equal(result.$m.consumer, metadata);
});
test("repeated extension graphs retain root and self identity across branches", () => {
  class A {
    toJSONY() {
      return {
        $m: { type: "object" as const, id: "root" },
        self: { $m: { type: "reference" as const, local: true as const }, $v: "root" },
      };
    }
  }
  const a = new A();
  const result = y4js(js4y({ left: [a], right: { a } })) as {
    left: { self: unknown }[];
    right: { a: unknown };
  };
  assert.equal(result.left[0], result.right.a);
  assert.equal(result.left[0]?.self, result.left[0]);
});
