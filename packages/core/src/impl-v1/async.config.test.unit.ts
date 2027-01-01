// FILE: packages/core/src/impl-v1/async.config.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import {
  JSONY,
  type JSONYNode,
  type JSONYAsyncContext,
  type JSONYAsyncPlugin,
  json4y,
  y4js,
} from "../index.ts";
import { deferred } from "./async.test-support.ts";

class Item {
  constructor(readonly id = 0) {}
}
const make = (convert: NonNullable<JSONYAsyncPlugin["toJSONYAsync"]>): JSONYAsyncPlugin => ({
  kind: "async",
  name: "fixture",
  accepts: (v) => v instanceof Item,
  toJSONYAsync: convert,
});
for (const count of [10, 32, 100])
  test(`[graph] ${count} independent overlapping snapshots with reverse completion`, async () => {
    class SnapshotChild {}
    const gates = Array.from({ length: count }, () => deferred<void>());
    const started = Array.from({ length: count }, () => deferred<void>());
    const jobs: Promise<JSONYNode>[] = [];
    try {
      for (let i = 0; i < count; i++) {
        const p = make(async (value, ctx) => {
          const id = (value as Item).id;
          started[id]!.resolve();
          await gates[id]!.promise;
          const shared = { id };
          const n = await ctx.enrich({ a: shared, b: shared, tag: new SnapshotChild() });
          return n;
        });
        JSONY.document.applyPlugins([
          p,
          { name: "snapshot-child", accepts: (v) => v instanceof SnapshotChild, toJSONY: () => json4y(i) },
        ]);
        jobs.push(JSONY.asyncEnrich(new Item(i)));
      }
      await Promise.all(started.map((g) => g.promise));
      JSONY.document.applyPlugins([]);
      for (let i = count - 1; i >= 0; i--) gates[i]!.resolve();
      const all = await Promise.all(jobs);
      for (let i = 0; i < count; i++) {
        const r: any = y4js(all[i]!);
        assert.equal(r.a, r.b);
        assert.equal(r.tag, i);
      }
    } finally {
      JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
    }
  });
test("snapshot retains custom codec through explicit nested context after await", async () => {
  const gate = deferred<void>();
  const started = deferred<void>();
  class Child {}
  const child = { name: "child", accepts: (v: unknown) => v instanceof Child, toJSONY: () => json4y("old") };
  try {
    JSONY.document.applyPlugins([
      child,
      make(async (_v, c) => {
        started.resolve();
        await gate.promise;
        return c.enrich(new Child());
      }),
    ]);
    const p = JSONY.asyncEnrich(new Item());
    await started.promise;
    JSONY.document.applyPlugins([]);
    gate.resolve();
    assert.equal(y4js(await p), "old");
    await assert.rejects(JSONY.asyncEnrich(new Child()));
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
test("snapshot context stringify retains negative zero and config", async () => {
  try {
    JSONY.document.applyPlugins([
      make(async (_v, c) => {
        await Promise.resolve();
        JSONY.document.applyPlugins([]);
        return JSONY.document.parse(await c.stringify({ n: -0 }));
      }),
    ]);
    const n = await JSONY.asyncEnrich(new Item());
    assert.ok(Object.is((y4js(n) as any).n, -0));
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
test("async replacement defensively copies callbacks", async () => {
  const p = make(async () => json4y("before"));
  const list = [p];
  try {
    JSONY.document.applyPlugins(list);
    (p as any).toJSONYAsync = async () => json4y("after");
    list.length = 0;
    assert.equal(y4js(await JSONY.asyncEnrich(new Item())), "before");
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
for (const when of ["before-await", "after-await"])
  test(`[adversarial] explicit context self recursion ${when}`, async () => {
    try {
      JSONY.document.applyPlugins([
        make(async (v, c) => {
          if (when === "after-await") await Promise.resolve();
          return c.enrich(v);
        }),
      ]);
      await assert.rejects(JSONY.asyncEnrich(new Item()), /recursive/);
    } finally {
      JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
    }
  });
test("[adversarial] fresh async context recursion is bounded", async () => {
  try {
    JSONY.document.applyPlugins([
      make(async (_v, c) => {
        await Promise.resolve();
        return c.enrich(new Item());
      }),
    ]);
    await assert.rejects(JSONY.asyncEnrich(new Item()), /nesting/);
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
test("[adversarial] immediate public async self recursion is bounded", async () => {
  try {
    JSONY.document.applyPlugins([make(async (v) => JSONY.asyncEnrich(v))]);
    await assert.rejects(JSONY.asyncEnrich(new Item()), /recursive/);
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
test("async callback sync facade invocation uses entry configuration", async () => {
  class Child {}
  try {
    JSONY.document.applyPlugins([
      { name: "child", accepts: (v) => v instanceof Child, toJSONY: () => json4y(7) },
      make(async () => {
        JSONY.document.applyPlugins([]);
        return JSONY.enrich(new Child());
      }),
    ]);
    assert.equal(y4js(await JSONY.asyncEnrich(new Item())), 7);
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
test("[adversarial] rejected async callback releases guards", async () => {
  const v = new Item();
  const err = new Error("first");
  try {
    JSONY.document.applyPlugins([
      make(async () => {
        throw err;
      }),
    ]);
    await assert.rejects(JSONY.asyncEnrich(v), (e) => e === err);
    JSONY.document.applyPlugins([make(async () => json4y(1))]);
    assert.equal(y4js(await JSONY.asyncEnrich(v)), 1);
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
const malformed: [string, unknown][] = [
  ["raw", 1],
  ["missing-meta", {}],
  ["null-meta", { $m: null }],
  ["unknown-type", { $m: { type: "invalid" } }],
  ["raw-child", { $m: { type: "object" }, a: 1 }],
  ["array-no-payload", { $m: { type: "array" } }],
  ["array-raw", { $m: { type: "array" }, $a: [1] }],
  ["primitive-mismatch", { $m: { type: "number" }, $v: "x" }],
  ["reserved", { $m: { type: "object" }, $anything: json4y(1) }],
  ["bad-reference", { $m: { type: "reference" }, $v: "" }],
  ["dangling", { $m: { type: "reference", local: true }, $v: "missing" }],
  [
    "duplicate-id",
    { $m: { type: "array" }, $a: [{ $m: { type: "object", id: "x" } }, { $m: { type: "object", id: "x" } }] },
  ],
  ["metadata-undefined", { $m: { type: "null", extra: undefined }, $v: null }],
  ["hybrid", { $m: { type: "object" }, $v: 1 }],
];
for (const [name, output] of malformed)
  test(`[adversarial] async output ${name} canonical rejection`, async () => {
    try {
      JSONY.document.applyPlugins([make(async () => output as JSONYNode)]);
      await assert.rejects(JSONY.asyncEnrich(new Item()));
    } finally {
      JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
    }
  });
for (const field of ["name", "accepts", "toJSONYAsync", "kind"])
  test(`[adversarial] invalid async configuration ${field}`, () => {
    const p: any = make(async () => json4y(1));
    p[field] = null;
    assert.throws(() => JSONY.document.applyPlugins([p]));
    assert.equal(JSONY.plain(1), 1);
  });
test("[adversarial] accepts cannot return a Promise", async () => {
  const p: any = make(async () => json4y(1));
  p.accepts = async () => true;
  try {
    JSONY.document.applyPlugins([p]);
    await assert.rejects(JSONY.asyncEnrich(new Item()), /boolean/);
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
test("[adversarial] materializer direct self-return", async () => {
  const p: JSONYAsyncPlugin = {
    kind: "async",
    name: "self",
    accepts: (v) => v instanceof Item,
    materialize: async (value) => ({ value }),
  };
  try {
    JSONY.document.applyPlugins([p]);
    await assert.rejects(JSONY.asyncEnrich(new Item()), /recursive/);
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
test("[graph][adversarial] materializer mutual alias cycle rejects", async () => {
  const a = new Item(),
    b = new Item();
  const p: JSONYAsyncPlugin = {
    kind: "async",
    name: "cycle",
    accepts: (v) => v instanceof Item,
    materialize: async (v) => ({ value: v === a ? b : a }),
  };
  try {
    JSONY.document.applyPlugins([p]);
    await assert.rejects(JSONY.asyncEnrich(a), /recursive/);
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
test("externalized async shared object uses one materialization", async () => {
  let calls = 0;
  const p = make(async () => {
    calls++;
    return { $m: { type: "reference" }, $v: "memory:opaque" };
  });
  try {
    JSONY.document.applyPlugins([p]);
    const x = new Item();
    const n = await JSONY.asyncEnrich({ a: x, b: x });
    assert.equal(calls, 1);
    assert.equal((n as any).a.$v, (n as any).b.$v);
    assert.throws(() => y4js(n), /resolver/);
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
test("[adversarial] async context cannot be reused after callback completion", async () => {
  let context: JSONYAsyncContext | undefined;
  try {
    JSONY.document.applyPlugins([
      make(async (_v, c) => {
        context = c;
        return json4y(1);
      }),
    ]);
    await JSONY.asyncEnrich(new Item());
    assert.throws(() => context?.encode(2), /closed/);
    await assert.rejects(context!.enrich(2), /closed/);
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
test("[adversarial] async accepts reentry inherits recursion guard", async () => {
  let nested: Promise<JSONYNode> | undefined;
  const p = make(async () => json4y(1));
  p.accepts = (v) => {
    nested = JSONY.asyncEnrich(v);
    nested.catch(() => {});
    return v instanceof Item;
  };
  try {
    JSONY.document.applyPlugins([p]);
    await JSONY.asyncEnrich(new Item());
    await assert.rejects(nested!, /recursive/);
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
test("sync plugin can start async facade with enclosing snapshot", async () => {
  let pending: Promise<JSONYNode> | undefined;
  class Sync {}
  try {
    JSONY.document.applyPlugins([
      ...JSONY.document.defaultPlugins,
      {
        name: "sync",
        accepts: (v) => v instanceof Sync,
        toJSONY: () => {
          JSONY.document.applyPlugins([]);
          pending = JSONY.asyncEnrich(new Blob(["x"]));
          return json4y(1);
        },
      },
    ]);
    assert.equal(JSONY.plain(new Sync()), 1);
    const r = y4js(await pending!) as Blob;
    assert.equal(await r.text(), "x");
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
test("[adversarial] fresh async fragment recursion is bounded", async () => {
  const p: JSONYAsyncPlugin = {
    kind: "async",
    name: "fresh",
    semantic: "fresh",
    accepts: (v) => v instanceof Item,
    create: () => ({}),
    async toJSONYAsync(_v, c) {
      await Promise.resolve();
      return { $m: { type: "object", plugin: "fresh" }, child: c.encode(new Item()) };
    },
  };
  try {
    JSONY.document.applyPlugins([p]);
    await assert.rejects(JSONY.asyncEnrich(new Item()), /depth/);
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
test("[adversarial] async plugin returning source object fails canonically", async () => {
  try {
    JSONY.document.applyPlugins([make(async (v) => v as JSONYNode)]);
    await assert.rejects(JSONY.asyncEnrich(new Item()), /canonical/);
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
test("[adversarial] transparent materializer cannot also own a semantic container", () => {
  assert.throws(
    () =>
      JSONY.document.applyPlugins([
        {
          kind: "async",
          name: "invalid",
          semantic: "invalid",
          accepts: () => false,
          create: () => ({}),
          materialize: async () => ({ value: 1 }),
        },
      ]),
    /invalid/,
  );
});
test("[adversarial] rejected async predicate is invalid without an unhandled rejection", async () => {
  const p: any = make(async () => json4y(1));
  p.accepts = async () => {
    throw new Error("predicate rejection");
  };
  try {
    JSONY.document.applyPlugins([p]);
    await assert.rejects(JSONY.asyncEnrich(new Item()), /boolean/);
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
