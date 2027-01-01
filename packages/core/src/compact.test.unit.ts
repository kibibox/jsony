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

test("Date and BigInt leaves preserve compact text, order, range and identity", () => {
  const date = new Date(-42);
  const text =
    '[{"$m":{"type":"object","plugin":"jsony:js:Date:1"},"milliseconds":-42},{"$m":{"type":"bigint"},"$v":"9007199254740993"}]';
  assert.equal(J.stringify([date, 9007199254740993n]), text);
  assert.deepEqual(J.parse(text), [date, 9007199254740993n]);
  const values = [0n, -1n, 2n ** 64n - 1n, -(2n ** 127n), 2n ** 1024n - 1n, 2n ** 8192n];
  assert.deepEqual(J.parse(J.stringify(values)), values);
  for (const ms of [-8640000000000000, 0, 8640000000000000]) {
    const input = { ["__proto__"]: new Date(ms), value: -7n };
    const output = J.parse(J.stringify(input));
    assert.deepEqual(output, input);
    assert.equal(Object.getPrototypeOf(output), Object.prototype);
  }
  const copy = J.parse(J.stringify([date, date])) as Date[];
  assert.equal(copy[0], copy[1]);
  assert.deepEqual(copy[0], date);
  assert.throws(() => J.stringify(new Date(NaN)), /invalid Date/);
  assert.throws(() => J.stringify(Object.assign(new Date(1), { extra: true })), /custom properties/);
});

test("compact parsing keeps the full grammar for ambiguous or malformed leaves", () => {
  const date = { $m: { type: "object", plugin: "jsony:js:Date:1" }, milliseconds: 1 };
  for (const invalid of [
    { ...date, milliseconds: 1.1 },
    { ...date, milliseconds: 8640000000000001 },
    { ...date, extra: 1 },
    { ...date, $m: { ...date.$m, local: true } },
    { $m: { type: "bigint", id: "bad" }, $v: "1" },
    { $m: { type: "bigint" }, $v: "+1" },
    { $v: "3" },
    { $m: { type: "object", plugin: "constructor" } },
    { $m: { type: "reference", local: true }, $v: "missing" },
    [1, 2].map(() => ({ $m: { type: "object", id: "same" } })),
  ]) {
    const wire = [date, invalid];
    assert.throws(() => J.parse(JSON.stringify(wire)), TypeError);
    assert.throws(() => J.decode(wire), TypeError);
  }
  assert.throws(() => J.parse('{"$m":{"type":"object","other":1e400}}'), /finite/);
  assert.throws(
    () => J.parse('{"$m":{"type":"object","plugin":"jsony:js:ArrayBuffer:1"},"bytes":[256]}'),
    /bytes/,
  );
  assert.throws(() => J.create({ plugins: [] }).parse(JSON.stringify(date)), /restoration plugin/);
  const custom = J.create({
    plugins: [
      {
        name: "replacement",
        semantic: "jsony:js:Date:1",
        accepts: (x) => x instanceof Date,
        toJSONY: () => ({ $m: { type: "object", plugin: "jsony:js:Date:1" } }),
        create: () => new Date(99),
      },
    ],
  });
  assert.deepEqual(custom.parse(JSON.stringify(date)), new Date(99));
  assert.deepEqual(custom.parse(custom.stringify(new Date(1))), new Date(99));
});

test("compact backing snapshots isolate source bytes and preserve partial view topology", () => {
  const full = J.create({ views: "full" });
  for (const buffer of [new ArrayBuffer(16), new SharedArrayBuffer(16)]) {
    const bytes = new Uint8Array(buffer);
    bytes.set([9, 8, 7, 6, 5, 4]);
    const words = new Uint16Array(buffer, 2, 2);
    const view = new DataView(buffer, 1, 4);
    assert.throws(() => J.stringify(words), /partial view/);
    const input = { words, view, bytes, again: words };
    const wire = full.encode(input);
    bytes.fill(0);
    const result = full.parse(JSON.stringify(wire)) as typeof input;
    assert.equal(result.words, result.again);
    assert.equal(result.words.buffer, result.view.buffer);
    assert.equal(result.bytes.buffer, result.view.buffer);
    assert.notEqual(result.bytes.buffer, buffer);
    assert.equal(result.bytes.buffer.constructor, buffer.constructor);
    assert.deepEqual(
      [result.words.byteOffset, result.words.length, result.view.byteOffset, result.view.byteLength],
      [2, 2, 1, 4],
    );
    assert.deepEqual([...result.bytes.slice(0, 6)], [9, 8, 7, 6, 5, 4]);
  }
});

test("compact backing validation checks the last byte without coercion", () => {
  class Derived extends Uint8Array {}
  assert.throws(() => J.stringify(new Derived(8)), /semantic plugin/);
  for (const type of ["ArrayBuffer", "SharedArrayBuffer"]) {
    const bytes: unknown[] = new Array(8192).fill(0);
    const text = () => JSON.stringify({ $m: { type: "object", plugin: "jsony:js:" + type + ":1" }, bytes });
    bytes[8191] = 255;
    assert.equal(new Uint8Array(J.parse(text()) as ArrayBufferLike)[8191], 255);
    for (const bad of [-1, 256, 0.5, "7", null]) {
      bytes[8191] = bad;
      assert.throws(() => J.parse(text()), /bytes/);
    }
  }
});
