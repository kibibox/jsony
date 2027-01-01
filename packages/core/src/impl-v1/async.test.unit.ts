// FILE: packages/core/src/impl-v1/async.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { JSONY, type JSONYNode, type JSONYAsyncPlugin, json4y, y4js } from "../index.ts";

test("[graph] root Promise resolves object containing itself", async () => {
  let fulfill!: (value: unknown) => void;
  const p = new Promise((r) => {
    fulfill = r;
  });
  const o = { p };
  fulfill(o);
  const restored = y4js(await JSONY.asyncEnrich(p)) as typeof o;
  assert.equal(restored.p, restored);
});
test("[adversarial] async semantic plugin duplicate graph ids reject", async () => {
  class X {}
  const plugin: JSONYAsyncPlugin = {
    kind: "async",
    name: "bad",
    semantic: "bad",
    accepts: (v) => v instanceof X,
    async toJSONYAsync() {
      return {
        $m: { type: "object", plugin: "bad" },
        a: { $m: { type: "object", id: "bad-id" } },
        b: { $m: { type: "object", id: "bad-id" } },
      };
    },
    create: () => ({}),
  };
  try {
    JSONY.document.applyPlugins([plugin]);
    await assert.rejects(JSONY.asyncEnrich(new X()), /duplicate/);
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
test("[adversarial] pending plugin canonical output accessors reject without evaluation", async () => {
  class X {}
  let touched = 0;
  const plugin: JSONYAsyncPlugin = {
    kind: "async",
    name: "bad",
    accepts: (v) => v instanceof X,
    async toJSONYAsync() {
      const n = { $m: { type: "object" } };
      Object.defineProperty(n, "x", {
        enumerable: true,
        get() {
          touched++;
          return json4y(1);
        },
      });
      return n as JSONYNode;
    },
  };
  try {
    JSONY.document.applyPlugins([plugin]);
    await assert.rejects(JSONY.asyncEnrich(new X()));
    assert.equal(touched, 0);
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
for (const representation of [
  json4y({ a: 1 }),
  { $m: { type: "object" }, a: { $m: { type: "array", id: "old" }, $a: [] } } as JSONYNode,
])
  test(`JSONYAware async wire equivalence ${JSON.stringify(representation)}`, async () => {
    const x = { toJSONY: () => representation };
    assert.equal(await JSONY.asyncStringify(x), JSONY.document.stringify(x));
  });
test("[adversarial] nested async semantic accessor is never executed", async () => {
  class X {}
  let reads = 0;
  const child = Object.defineProperty({}, "$m", {
    enumerable: true,
    get() {
      reads++;
      return { type: "null" };
    },
  });
  const p: JSONYAsyncPlugin = {
    kind: "async",
    name: "bad",
    semantic: "bad",
    accepts: (v) => v instanceof X,
    create: () => ({}),
    async toJSONYAsync() {
      return { $m: { type: "object", plugin: "bad" }, child } as unknown as JSONYNode;
    },
  };
  try {
    JSONY.document.applyPlugins([p]);
    await assert.rejects(JSONY.asyncEnrich(new X()));
    assert.equal(reads, 0);
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
test("custom sync primitive/function codec keeps async wire equivalence", async () => {
  const fn = () => 1;
  const p = { name: "function", accepts: (v: unknown) => v === fn, toJSONY: () => json4y({ wrapped: [1] }) };
  try {
    JSONY.document.applyPlugins([p]);
    for (const x of [fn, { fn, nested: [fn] }])
      assert.equal(await JSONY.asyncStringify(x), JSONY.document.stringify(x));
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
test("[graph] custom sync function codec local ids are rebased in async containing graph", async () => {
  const fn = () => 1;
  const p = {
    name: "function",
    accepts: (v: unknown) => v === fn,
    toJSONY: (): JSONYNode => ({
      $m: { type: "object", id: "own" },
      self: { $m: { type: "reference", local: true }, $v: "own" },
    }),
  };
  try {
    JSONY.document.applyPlugins([p]);
    const x = { fn, second: fn };
    const n = await JSONY.asyncEnrich(x);
    assert.equal(await JSONY.asyncStringify(x), JSONY.document.stringify(x));
    const r: any = y4js(n);
    assert.equal(r.fn.self, r.fn);
    assert.equal(r.second.self, r.second);
    assert.notEqual(r.fn, r.second);
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
