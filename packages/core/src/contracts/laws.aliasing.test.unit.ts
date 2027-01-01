// FILE: packages/core/src/contracts/laws.aliasing.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONValue, js4y, json4y, normalizeJSONY, withJSONYMeta, y4js, y4json } from "../index.ts";

for (const [name, input] of Object.entries({
  object: { a: [1, { b: 2 }] },
  array: [{ n: 1 }, []],
  prototype: Object.fromEntries([["__proto__", { value: 2 }]]),
})) {
  test(`copy and mutation boundaries: ${name}`, () => {
    const before = structuredClone(input);
    const doc = json4y(input as JSONValue);
    const snapshot = JSON.stringify(doc);
    assert.deepEqual(input, before);
    const projected = y4json(doc) as object;
    Object.assign(projected, { changed: true });
    assert.equal(JSON.stringify(doc), snapshot);
    const restored = y4js(doc) as object;
    Object.assign(restored, { changed: true });
    assert.equal(JSON.stringify(doc), snapshot);
    assert.equal(normalizeJSONY(doc), doc);
    const enriched = withJSONYMeta(doc, {
      context: { permissions: [true, false, "urn:rule"], $m: { type: "reference" } },
    });
    assert.equal(JSON.stringify(doc), snapshot);
    assert.notEqual(enriched.$m, doc.$m);
    assert.deepEqual(y4json(enriched), before);
    assert.deepEqual(js4y(input), js4y(input));
  });
}
for (const [name, metadata] of Object.entries({
  permission: { read: true, delete: "urn:deny" },
  paging: { offset: 0, limit: 20, total: 40 },
  filter: { query: "\u0000", filters: [{ x: null }] },
  protocol: { $m: { type: "reference" }, $v: "javascript:throw 1" },
  empty: {},
  array: [null, true, "x"],
}))
  test(`metadata preservation and collision: ${name}`, () => {
    const doc = withJSONYMeta(json4y({ a: 1 }), { context: metadata });
    assert.equal(normalizeJSONY(doc), doc);
    assert.deepEqual(withJSONYMeta(doc, { context: structuredClone(metadata) }), doc);
    assert.deepEqual(JSON.parse(JSON.stringify(doc)).$m.context, metadata);
    assert.throws(() => withJSONYMeta(doc, { context: "different" }), /conflict/);
    assert.deepEqual(y4json(doc), { a: 1 });
  });
for (const depth of [64, 128, 220])
  test(`practical depth ${depth} through all conversions`, () => {
    let value: JSONValue = null;
    for (let i = 0; i < depth; i++) value = i % 2 ? [value] : { child: value };
    assert.deepEqual(y4json(json4y(value)), value);
    assert.deepEqual(y4js(js4y(value)), value);
  });
