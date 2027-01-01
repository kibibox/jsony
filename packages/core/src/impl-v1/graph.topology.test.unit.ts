// FILE: packages/core/src/impl-v1/graph.topology.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONYNode, js4y, json4y, validateJSONY, y4js } from "../index.ts";
import { wire } from "../test-support.ts";

function at(x: unknown, ...keys: (string | number)[]): unknown {
  for (const k of keys) x = (x as Record<string, unknown>)[k];
  return x;
}
for (const length of [1, 2, 3, 40])
  test(`graph: ${length}-object cycle`, () => {
    const nodes = Array.from({ length }, () => ({ next: null as unknown }));
    nodes.forEach((n, i) => {
      n.next = nodes[(i + 1) % length];
    });
    const restored = y4js(wire(js4y(nodes[0])));
    let cursor = restored;
    for (let i = 0; i < length; i++) cursor = at(cursor, "next");
    assert.equal(cursor, restored);
  });
for (const [name, shared] of [
  ["object", { x: 1 }],
  ["array", [1, 2]],
  ["empty object", {}],
  ["empty array", []],
] as const)
  test(`graph: shared ${name}`, () => {
    const r = y4js(wire(js4y({ a: shared, b: shared, deep: { c: shared } })));
    assert.equal(at(r, "a"), at(r, "b"));
    assert.equal(at(r, "a"), at(r, "deep", "c"));
  });
test("graph: object-array-parent", () => {
  const x: { array: unknown[] } = { array: [] };
  x.array.push(x);
  const r = y4js(wire(js4y(x)));
  assert.equal(at(r, "array", 0), r);
});
test("graph: array-object-array", () => {
  const x: unknown[] = [];
  x.push({ parent: x });
  const r = y4js(wire(js4y(x)));
  assert.equal(at(r, 0, "parent"), r);
});
test("graph: independent cycles", () => {
  const a: { self?: unknown } = {},
    b: { self?: unknown } = {};
  a.self = a;
  b.self = b;
  const r = y4js(wire(js4y([a, b])));
  assert.equal(at(r, 0, "self"), at(r, 0));
  assert.equal(at(r, 1, "self"), at(r, 1));
  assert.notEqual(at(r, 0), at(r, 1));
});
test("graph: cycle plus shared extended values", () => {
  const child = { nan: NaN, minus: -0 };
  const x: { a: unknown; b: unknown; self?: unknown } = { a: child, b: child };
  x.self = x;
  const r = y4js(wire(js4y(x)));
  assert.equal(at(r, "self"), r);
  assert.equal(at(r, "a"), at(r, "b"));
  assert.ok(Object.is(at(r, "a", "minus"), -0));
  assert.ok(Number.isNaN(at(r, "b", "nan")));
});
test("graph: wide shared graph", () => {
  const child = { value: 1 };
  const x = Array.from({ length: 128 }, () => child);
  const r = y4js(wire(js4y(x))) as unknown[];
  assert.equal(r.length, 128);
  assert.ok(r.every((v) => v === r[0]));
});
test("graph: forward reference allocation", () => {
  const y: JSONYNode = {
    $m: { type: "array" },
    $a: [
      { $m: { type: "reference", local: true }, $v: "later" },
      { $m: { type: "array", id: "later" }, $a: [json4y(1)] },
    ],
  };
  const r = y4js(wire(y)) as unknown[];
  assert.equal(r[0], r[1]);
});
test("graph: local anchors do not escape a document", () => {
  y4js(js4y({ a: 1 }));
  assert.throws(() => y4js({ $m: { type: "reference", local: true }, $v: "n1" }), /dangling/);
});
test("graph: duplicate ids reject", () =>
  assert.throws(
    () =>
      validateJSONY({
        $m: { type: "array" },
        $a: [{ $m: { type: "object", id: "x" } }, { $m: { type: "array", id: "x" }, $a: [] }],
      }),
    /duplicate/,
  ));
test("graph: local versus external same-text anchors", () =>
  assert.throws(
    () => y4js({ $m: { type: "array", id: "same" }, $a: [{ $m: { type: "reference" }, $v: "same" }] }),
    /application resolver/,
  ));
test("graph: independent serializations have independent allocations", () => {
  const source = {};
  const a = y4js(js4y(source)),
    b = y4js(js4y(source));
  assert.notEqual(a, b);
});
