// FILE: packages/core/src/contracts/json.hypotheses.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import {
  JSONY,
  type JSONValue,
  type JSONYNode,
  type JSONYMeta,
  type JSONYObject,
  normalizeJSONY,
  validateJSONY,
  validateJSONYSchema,
  withJSONYMeta,
} from "../index.ts";

const contexts: Record<string, JSONValue> = {
  null: null,
  empty: [],
  object: {},
  prose: "probably search",
  number: 0.25,
  negativeZero: -0,
  boolean: false,
  mixed: [
    "possible",
    3,
    true,
    null,
    { related: ["urn:example:concept:search", "https://example.test/?x=1"] },
  ],
  unicode: "Вероятно 🌍\u0000",
  hostileKeys: JSON.parse('{"__proto__":{"polluted":true},"constructor":{"prototype":1}}'),
  annotated: { $m: { type: "string", hypotheses: ["nested note"] }, $v: "context" },
  opaqueReference: { $m: { type: "reference", local: true }, $v: "not-an-enclosing-anchor" },
};
for (const [name, hypotheses] of Object.entries(contexts))
  test(`hypotheses shape ${name}: opaque wire preservation and plain stripping`, async () => {
    const metadata: JSONYMeta = { type: "string", hypotheses };
    const typed: JSONValue | undefined = metadata.hypotheses;
    assert.deepEqual(typed, hypotheses);
    const node = withJSONYMeta("checked", { hypotheses });
    const before = JSONY.document.stringify(node);
    assert.equal(normalizeJSONY(node), node);
    assert.equal(JSONY.enrich(node), node);
    assert.equal(await JSONY.asyncEnrich(node), node);
    assert.deepEqual(JSONY.document.parse(before), node);
    assert.equal(await JSONY.asyncStringify(node), before);
    assert.equal(JSONY.plain(node), "checked");
    assert.equal(JSONY.simplify(node), '"checked"');
    assert.equal(JSONY.document.stringify(node), before);
  });
for (const [name, value] of Object.entries({
  object: { a: 1 },
  array: [1, null],
  string: "s",
  number: 2,
  boolean: true,
  null: null,
}))
  test(`hypotheses placement ${name}: metadata is local to root and nested nodes`, () => {
    const child = withJSONYMeta(value, { hypotheses: ["local"] });
    const root: JSONYNode = { $m: { type: "object" }, child };
    const wire = JSONY.document.parse(JSONY.document.stringify(root));
    assert.equal(wire.$m.hypotheses, undefined);
    assert.deepEqual(JSONY.plain(wire), { child: value });
    assert.deepEqual(((wire as JSONYObject).child as JSONYNode).$m.hypotheses, ["local"]);
  });
for (const urn of [
  "urn:example:site:alpha",
  "urn:example:other:concept:search-input",
  "URN:opaque:大小",
  "urn:",
  "javascript:throw 1",
  "https://x.test/?token=opaque",
  "  not a validated identifier  ",
  "urn:x:\u0000#../%00",
])
  test(`opaque hypotheses identifier ${JSON.stringify(urn)}`, () => {
    const node = withJSONYMeta(1, { hypotheses: [urn] });
    assert.deepEqual(JSONY.document.parse(JSONY.document.stringify(node)).$m.hypotheses, [urn]);
    assert.equal(JSONY.plain(node), 1);
  });
const bad: Record<string, unknown> = {
  undefined,
  nan: NaN,
  infinity: Infinity,
  bigint: 1n,
  symbol: Symbol("x"),
  function: () => 0,
  date: new Date(0),
  map: new Map(),
  set: new Set(),
  weak: new WeakMap(),
  promise: Promise.resolve(1),
  sparse: Array(2),
  bytes: new Uint8Array([1]),
};
for (const [name, value] of Object.entries(bad))
  test(`hypotheses rejects non-JSON ${name}`, () => {
    const node = { $m: { type: "null", hypotheses: value }, $v: null };
    assert.throws(() => validateJSONY(node), TypeError);
    assert.throws(() => JSONY.enrich(node), TypeError);
    assert.throws(() => withJSONYMeta(null, { hypotheses: value as JSONValue }), TypeError);
  });
for (const at of ["field", "nested", "array"])
  test(`hypotheses rejects accessor at ${at} without invoking it`, () => {
    let calls = 0;
    const getter = {
      get: () => {
        calls++;
        throw Error("executed");
      },
      enumerable: true,
    };
    const hypotheses: object = at === "array" ? [null] : {};
    Object.defineProperty(hypotheses, at === "array" ? "0" : "note", getter);
    const meta =
      at === "field"
        ? Object.defineProperty({ type: "null" }, "hypotheses", getter)
        : { type: "null", hypotheses };
    assert.throws(() => validateJSONY({ $m: meta, $v: null }), /data properties/);
    assert.equal(calls, 0);
  });
test("hypotheses rejects hidden/symbol properties and cycles; shared JSON subtrees remain legal", () => {
  for (const value of [Object.defineProperty({}, "x", { value: 1 }), { [Symbol("x")]: 1 }])
    assert.throws(() => withJSONYMeta(null, { hypotheses: value as JSONValue }));
  const cycle: Record<string, JSONValue> = {};
  cycle.self = cycle;
  assert.throws(() => withJSONYMeta(null, { hypotheses: cycle }), /cyclic/);
  const common = { note: "shared" };
  assert.deepEqual(
    JSONY.document.parse(JSONY.document.stringify(withJSONYMeta(null, { hypotheses: [common, common] }))).$m
      .hypotheses,
    [common, common],
  );
});
for (const depth of [32, 220, 260])
  test(`hypotheses existing metadata depth guard ${depth}`, () => {
    let hypotheses: JSONValue = null;
    for (let i = 0; i < depth; i++) hypotheses = [hypotheses];
    const run = () => withJSONYMeta(null, { hypotheses });
    if (depth > 255) assert.throws(run, /depth limit/);
    else assert.deepEqual(JSONY.document.parse(JSONY.document.stringify(run())).$m.hypotheses, hypotheses);
  });
test("hypotheses do not override permissions, exact type or checked values", () => {
  const node = withJSONYMeta(
    { allowed: false },
    {
      permissions: { write: false },
      exact: "checked:record",
      hypotheses: { permissions: { write: true }, exact: "admin", allowed: true, authority: "urn:root" },
    },
  );
  assert.deepEqual(node.$m.permissions, { write: false });
  assert.equal(node.$m.exact, "checked:record");
  assert.deepEqual(JSONY.plain(node), { allowed: false });
  assert.throws(() => validateJSONY({ ...node, $m: { ...node.$m, type: "string" } }));
  assert.throws(() => validateJSONYSchema({ "x-jsony": { hypotheses: true } }), /hypotheses/);
});
test("metadata-shaped context is inert; enclosing graph and reserved-field rules still reject", () => {
  const context = { $m: { type: "reference", local: true }, $v: "missing" };
  const node = withJSONYMeta(null, { hypotheses: context });
  assert.doesNotThrow(() => validateJSONY(node));
  assert.throws(() => validateJSONY(context), /dangling/);
  assert.throws(
    () => validateJSONY({ $m: { type: "object", hypotheses: context }, $reserved: JSONY.enrich(1) }),
    /reserved/,
  );
});
test("hypotheses merge is structural equality or conflict, never union/deduplication", () => {
  const hypotheses = { a: ["same", "same"], b: 1 };
  const node = withJSONYMeta(1, { hypotheses });
  assert.deepEqual(withJSONYMeta(node, { hypotheses: { b: 1, a: ["same", "same"] } }), node);
  for (const other of [{ a: ["same"], b: 1 }, ["extra"], null])
    assert.throws(() => withJSONYMeta(node, { hypotheses: other }), /conflict/);
  assert.deepEqual(hypotheses, { a: ["same", "same"], b: 1 });
});
test("existing shallow metadata ownership is explicit; wire copies detach caller mutation", () => {
  const hypotheses = { notes: ["before"] };
  const original = JSONY.enrich(1);
  const node = withJSONYMeta(original, { hypotheses });
  const detached = JSONY.document.parse(JSONY.document.stringify(node));
  assert.equal(node.$m.hypotheses, hypotheses);
  assert.equal(original.$m.hypotheses, undefined);
  hypotheses.notes.push("after");
  assert.deepEqual(node.$m.hypotheses, hypotheses);
  assert.deepEqual(detached.$m.hypotheses, { notes: ["before"] });
});
test("frozen hypotheses and canonical source are never mutated by repeated boundaries", () => {
  const hypotheses = Object.freeze({ notes: Object.freeze(["opaque"]) });
  const node = Object.freeze(withJSONYMeta(1, { hypotheses }));
  Object.freeze(node.$m);
  let result = node;
  for (let i = 0; i < 100; i++) result = JSONY.document.parse(JSONY.document.stringify(JSONY.enrich(result)));
  assert.deepEqual(result, node);
  assert.equal(JSONY.plain(result), 1);
});
test("absent hypotheses stays absent instead of acquiring defaults", () => {
  assert.equal(
    Object.hasOwn(JSONY.document.parse(JSONY.document.stringify({ a: 1 })).$m, "hypotheses"),
    false,
  );
});
