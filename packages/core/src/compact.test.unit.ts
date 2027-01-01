// FILE: packages/core/src/compact.test.unit.ts
import test from "node:test";
import assert from "node:assert/strict";
import { JSONY as J, JSONYDocument, defaultSystemPlugins, withJSONYMeta, y4js } from "./index.ts";
for (const x of [
  42,
  false,
  null,
  "λ",
  [],
  {},
  [{}, [true, 1]],
  JSON.parse('{"__proto__":3,"constructor":false}'),
  Array.from({ length: 1000 }, (_, id) => ({ id })),
]) {
  test(`ordinary JSON ${JSON.stringify(x).slice(0, 20)}`, () => {
    assert.deepEqual(J.encode(x), x);
    assert.equal(J.stringify(x), JSON.stringify(x));
    assert.deepEqual(J.parse(J.stringify(x)), x);
  });
}
for (const x of [
  undefined,
  0n,
  -1n,
  1n,
  2n ** 150n,
  -(2n ** 150n),
  NaN,
  Infinity,
  -Infinity,
  -0,
  { a: undefined },
  [undefined, null],
]) {
  test(`scalar ${String(x)}`, () => {
    assert.deepEqual(J.decode(J.encode(x)), x);
    assert.deepEqual(J.parse(J.stringify(x)), x);
  });
}
for (const codec of [
  J,
  J.create({ prefix: "@" }),
  J.create({ keys: { meta: "__meta", value: "__value", array: "__array" } }),
]) {
  test(`shared topology ${codec.stringify(undefined)}`, () => {
    const map = new Map(),
      set = new Set(),
      array: unknown[] = [],
      buffer = new ArrayBuffer(8);
    const x = { map, set, array, date: new Date(9), buf: new Uint8Array(buffer), view: new DataView(buffer) };
    map.set(x, map);
    set.add(set);
    array.push(array, x);
    const graph = [x, x, { ...x }];
    const text = codec.stringify(graph);
    const [a, b, c] = codec.parse(text) as [typeof x, typeof x, typeof x];
    assert.equal(a, b);
    assert.notEqual(a, c);
    assert.equal(a.array, c.array);
    assert.equal(a.date, c.date);
    assert.equal(a.map, c.map);
    assert.equal(a.set, c.set);
    assert.equal(a.array[0], a.array);
    assert.equal(a.array[1], a);
    assert.equal(a.map.get(a), a.map);
    assert(a.set.has(a.set));
    assert.equal(a.buf.buffer, a.view.buffer);
    assert.equal(codec.stringify([a, b, c]), text);
    const doc = withJSONYMeta(4.5, { currency: "USD" });
    assert.deepEqual(codec.annotate(codec.compact(doc)), doc);
  });
}
test("notation isolation and forward refs", async () => {
  await Promise.all(
    ["@", "#", "!"].map(async (prefix) => {
      const j = J.create({ prefix });
      const x = { $m: 1, $a: undefined, $v: 2n, $gt: new Date(9) };
      await Promise.resolve();
      assert.deepEqual(j.parse(j.stringify(x)), x);
    }),
  );
  const [a, b] = J.decode([
    { $m: { type: "reference", local: true }, $v: "f" },
    { $m: { type: "object", id: "f" } },
  ]) as unknown[];
  assert.equal(a, b);
  assert.equal(
    (
      y4js(
        J.document.parse(
          '{"$m":{"type":"object","plugin":"jsony:js:Date:1","id":"n1"},"milliseconds":{"$m":{"type":"number"},"$v":42}}',
        ),
      ) as Date
    ).getTime(),
    42,
  );
});
test("malformed inputs", () => {
  for (const prefix of ["", "abc", "\n", "__proto__"]) assert.throws(() => J.create({ prefix }));
  for (const meta of ["", "__proto__", "v", "constructor"])
    assert.throws(() => J.create({ keys: { meta, value: "v", array: "a" } }));
  for (const x of [
    { $m: null },
    { $x: 1 },
    { $m: { type: "number" }, $v: 3, $a: [] },
    { $m: { type: "reference", local: true }, $v: "x" },
    [1, 2].map(() => ({ $m: { type: "object", id: "x" } })),
    { $m: { type: "object", plugin: "unknown" } },
    ...["-0", "00", "01", "1.2", "1e2", "+2", ""].map(($v) => ({ $m: { type: "bigint" }, $v })),
  ])
    assert.throws(() => J.decode(x));
  let called = false;
  for (const x of [
    Array(1),
    {
      get x() {
        called = true;
        return 1;
      },
    },
    {
      toJSON() {
        called = true;
      },
    },
    { $m: 3 },
    Array.from({ length: 260 }).reduce((x) => [x], 0 as unknown),
  ])
    assert.throws(() => J.encode(x));
  assert(!called);
});
test("concurrent materialization and explicit plugin sets", async () => {
  for (const prefix of ["@", "#"]) {
    const j = J.create({ prefix });
    const [a, b] = await Promise.all([
      j.asyncEncode(Promise.resolve(new Date(42))),
      J.asyncEncode(Promise.resolve(new Date(3))),
    ]);
    assert.deepEqual(j.decode(a), new Date(42));
    assert.deepEqual(J.decode(b), new Date(3));
  }
  const x = J.create({ plugins: [] });
  assert.throws(() => x.encode(new Date()));
  assert.deepEqual(x.encode({ a: 3 }), { a: 3 });
  assert.throws(() => J.decode({ $m: { type: "object", plugin: "jsony:js:ArrayBuffer:1" }, bytes: [256] }));
});
test("invalid configuration fails before accessors and duplicate claims", () => {
  let invoked = false;
  assert.throws(() =>
    J.create({
      get prefix() {
        invoked = true;
        return "@";
      },
    }),
  );
  assert(!invoked);
  const plugin = J.document.defaultPlugins[0];
  assert(plugin);
  assert.throws(() => J.create({ plugins: [plugin, plugin] }));
});
test("seed 2289 preserves graphs and deterministic traversal", () => {
  let seed = 2289;
  const pick = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % 20;
  };
  for (let i = 0; i < 80; i++) {
    const nodes = Array.from({ length: 20 }, (_, id) => ({ id, next: [] as unknown[] }));
    for (const n of nodes) n.next.push(nodes[pick()], nodes[pick()]);
    const text = J.stringify(nodes);
    const copy = J.parse(text) as typeof nodes;
    assert.equal(J.stringify(copy), text);
    for (const n of nodes)
      for (const [k, target] of (n.next as typeof nodes).entries())
        assert.equal(copy[n.id]?.next[k], copy[target.id]);
  }
});
test("flat records in rich documents stay detached and retain sensitive properties", () => {
  const x = JSON.parse('{"leaf":{"__proto__":1,"constructor":false}}');
  const wire = J.encode({ ...x, when: new Date(42) }) as typeof x;
  const y = J.decode(wire) as typeof x;
  assert.deepEqual(y.leaf, x.leaf);
  assert.notEqual(y.leaf, wire.leaf);
  assert.throws(() => J.parse('{"a":{"$other":false},"b":{"$m":{"type":"undefined"},"$v":null}}'));
  let reads = 0;
  assert.throws(() =>
    J.encode({
      get bad() {
        reads++;
        return 1;
      },
    }),
  );
  assert.equal(reads, 0);
});

test("root document namespace preserves annotated operations and compact isolation", async () => {
  const d = J.document;
  assert.equal(d, JSONYDocument);
  for (const method of ["enrich", "plain", "simplify", "asyncEnrich", "asyncStringify"] as const) {
    assert.equal(typeof J[method], "function");
    assert.equal(J[method], d[method]);
  }
  assert(Object.isFrozen(J) && Object.isFrozen(d));
  assert.deepEqual(Object.keys(J).sort(), [
    "annotate",
    "asyncEncode",
    "asyncEnrich",
    "asyncStringify",
    "compact",
    "create",
    "decode",
    "document",
    "encode",
    "enrich",
    "parse",
    "plain",
    "simplify",
    "stringify",
  ]);
  assert.deepEqual(Object.keys(d).sort(), [
    "applyPlugins",
    "asyncEnrich",
    "asyncStringify",
    "defaultPlugins",
    "enrich",
    "parse",
    "plain",
    "simplify",
    "stringify",
  ]);
  const annotated = '{"$m":{"type":"number"},"$v":42}';
  assert.equal(J.stringify(42), "42");
  assert.equal(J.parse("42"), 42);
  assert.equal(d.stringify(42), annotated);
  assert.deepEqual(d.parse(annotated), d.enrich(42));
  assert.equal(d.plain(d.parse(annotated)), 42);
  assert.equal(d.simplify(d.enrich(42)), "42");
  assert.deepEqual(await d.asyncEnrich(Promise.resolve(42)), d.enrich(42));
  assert.equal(await d.asyncStringify(Promise.resolve(42)), annotated);
  for (const api of [d, JSONYDocument]) assert.throws(() => api.parse('{"$m":false}'));
  const custom = J.create({ prefix: "@" });
  assert(!("document" in custom));
  const date = new Date(42);
  const graph: unknown[] = [date, date];
  graph.push(graph);
  for (const result of [J.parse(J.stringify(graph)), y4js(d.parse(d.stringify(graph)))]) {
    assert(Array.isArray(result));
    assert.deepEqual(result[0], date);
    assert.equal(result[0], result[1]);
    assert.equal(result[2], result);
  }
  assert.deepEqual(d.defaultPlugins, defaultSystemPlugins);
  try {
    d.applyPlugins([]);
    assert.throws(() => JSONYDocument.enrich(date));
    assert.throws(() => J.enrich(date));
    assert.deepEqual(J.parse(J.stringify(date)), date);
    assert.deepEqual(custom.parse(custom.stringify(date)), date);
  } finally {
    JSONYDocument.applyPlugins(d.defaultPlugins);
  }
  assert.deepEqual(y4js(d.enrich(date)), date);
});
