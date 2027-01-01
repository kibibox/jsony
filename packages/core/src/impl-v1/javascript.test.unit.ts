// FILE: packages/core/src/impl-v1/javascript.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONYNode, type JSONYPlugin, js4y, json4y, y4js } from "../index.ts";

class Value {}
const node = (): JSONYNode => ({ $m: { type: "object", plugin: "test:recursive" } });
test("restoration re-entry across y4js calls is bounded", () => {
  const plugin: JSONYPlugin = {
    name: "recursive",
    semantic: "test:recursive",
    accepts: () => true,
    toJSONY: node,
    create: () => y4js(node(), { plugins: [plugin] }) as object,
  };
  assert.throws(() => y4js(node(), { plugins: [plugin] }), {
    name: "TypeError",
    message: /restoration.*limit/,
  });
});
test("decode context cannot interpret unvalidated invented nodes", () => {
  const plugin: JSONYPlugin = {
    name: "fake",
    semantic: "test:recursive",
    accepts: () => true,
    toJSONY: node,
    create: (_n, c) => ({ value: c.decode({ $m: { type: "number" }, $v: "bad" } as unknown as JSONYNode) }),
  };
  assert.throws(() => y4js(node(), { plugins: [plugin] }), /context|validated/);
});
test("contextual encoder output still undergoes canonical validation", () => {
  const plugin: JSONYPlugin = {
    name: "bad",
    semantic: "test:recursive",
    accepts: () => true,
    toJSONY: () => ({ $m: { type: "object", plugin: "test:recursive" }, raw: 1 }) as unknown as JSONYNode,
    create: () => ({}),
  };
  assert.throws(() => js4y(new Value(), { plugins: [plugin] }), /canonical/);
});
test("plugin self-return, forged identity and duplicate grammar IDs fail", () => {
  for (const output of [
    new Value(),
    { $m: { type: "object", plugin: "wrong" } },
    { $m: { type: "object", plugin: "test:recursive", id: "forged" } },
  ]) {
    const plugin: JSONYPlugin = {
      name: "bad",
      semantic: "test:recursive",
      accepts: () => true,
      toJSONY: () => output as JSONYNode,
      create: () => ({}),
    };
    assert.throws(() => js4y(new Value(), { plugins: [plugin] }), /envelope/);
  }
});
test("construction cycles reject rather than inventing partially typed objects", () => {
  const plugin: JSONYPlugin = {
    name: "bad",
    semantic: "test:recursive",
    accepts: () => true,
    toJSONY: node,
    create: (n, c) => c.decode(n) as object,
  };
  assert.throws(() => y4js(node(), { plugins: [plugin] }), /allocation/);
});
test("plugin allocations must return objects", () => {
  const plugin: JSONYPlugin = {
    name: "bad",
    semantic: "test:recursive",
    accepts: () => true,
    toJSONY: node,
    create: () => 1 as unknown as object,
  };
  assert.throws(() => y4js(node(), { plugins: [plugin] }), /allocation/);
});
test("legacy external reference plugins retain resolver boundary", () => {
  const plugin: JSONYPlugin = {
    name: "ref",
    accepts: () => true,
    toJSONY: () => ({ $m: { type: "reference" }, $v: "external" }),
  };
  assert.throws(() => y4js(js4y(new Value(), { plugins: [plugin] })), /resolver/);
  assert.deepEqual(y4js(json4y({ ok: true })), { ok: true });
});
test("restoration guard releases after a callback throws", () => {
  const input = node();
  let broken = true;
  const plugin: JSONYPlugin = {
    name: "recovery",
    semantic: "test:recursive",
    accepts: () => true,
    toJSONY: node,
    create: () => {
      if (broken) throw new Error("broken");
      return {};
    },
  };
  assert.throws(() => y4js(input, { plugins: [plugin] }), /broken/);
  broken = false;
  assert.deepEqual(y4js(input, { plugins: [plugin] }), {});
});
test("restoration same-document re-entry and hydrate re-entry reject", () => {
  const input = node();
  const plugin: JSONYPlugin = {
    name: "reentry",
    semantic: "test:recursive",
    accepts: () => true,
    toJSONY: node,
    create: () => ({}),
    hydrate: () => {
      y4js(input, { plugins: [plugin] });
    },
  };
  assert.throws(() => y4js(input, { plugins: [plugin] }), /recursive restoration/);
});
test("contextual output accessors cannot bypass canonical descriptor checks", () => {
  for (const location of ["metadata", "child", "identity"]) {
    let calls = 0;
    const output: Record<string, unknown> = { $m: { type: "object", plugin: "test:recursive" } };
    const target = location === "identity" ? (output.$m as object) : output;
    Object.defineProperty(
      target,
      location === "metadata" ? "$m" : location === "identity" ? "plugin" : "child",
      {
        enumerable: true,
        get() {
          calls++;
          return location === "metadata" ? { type: "object", plugin: "test:recursive" } : json4y(1);
        },
      },
    );
    const plugin: JSONYPlugin = {
      name: "getter",
      semantic: "test:recursive",
      accepts: () => true,
      toJSONY: () => output as unknown as JSONYNode,
      create: () => ({}),
    };
    assert.throws(() => js4y(new Value(), { plugins: [plugin] }), TypeError);
    assert.equal(calls, 0);
  }
});
