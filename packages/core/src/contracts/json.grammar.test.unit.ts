// FILE: packages/core/src/contracts/json.grammar.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONValue, json4y, normalizeJSONY, withJSONYMeta, y4json } from "../index.ts";
import { roundTrip, wire } from "../test-support.ts";

const cases: [string, JSONValue][] = [
  ["null", null],
  ["true", true],
  ["false", false],
  ["empty string", ""],
  ["ASCII", "hello"],
  ["Unicode", "é漢字🧬"],
  ["escapes", '"\\\n\t\r\b\f'],
  ["NUL", "\0"],
  ["lone surrogate", "\ud800"],
  ["zero", 0],
  ["negative zero", -0],
  ["integer", 42],
  ["negative integer", -42],
  ["fraction", 0.125],
  ["small exponent", 1e-200],
  ["large exponent", 1e200],
  ["minimum", Number.MIN_VALUE],
  ["maximum", Number.MAX_VALUE],
  ["safe integer", Number.MAX_SAFE_INTEGER],
  ["empty array", []],
  ["empty object", {}],
  ["mixed array", [null, true, 3, "x", {}, []]],
  ["nested object", { a: { b: [1, { c: false }] } }],
  ["empty and Unicode keys", { "": 1, 漢字: 2 }],
  ["deep", Array.from({ length: 80 }).reduce<JSONValue>((x) => ({ child: x }), null)],
  ["wide", Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`k${i}`, i]))],
];
for (const [name, value] of cases)
  test(`JSON grammar: ${name}`, () => {
    roundTrip(value);
    const node = json4y(value);
    assert.equal(node.$m.type, value === null ? "null" : Array.isArray(value) ? "array" : typeof value);
    if (Array.isArray(value)) assert.ok(Object.hasOwn(node, "$a"));
    else if (value === null || typeof value !== "object") assert.ok(Object.hasOwn(node, "$v"));
  });
const metadata: [string, JSONValue][] = [
  ["text", "x"],
  ["number", 12],
  ["boolean", false],
  ["null", null],
  ["array", [1, {}, null]],
  ["object", { a: true }],
  ["looks like JSONY", { $m: { type: "not-a-node" }, $v: 1 }],
  ["permissions", { update: true, delete: "urn:example:allowed-by:pin" }],
  ["offset", 10],
  ["limit", 20],
  ["total", 500],
  ["page", 3],
  ["query", "word"],
  ["filters", { active: true }],
  ["Unicode", { 文: "🧬" }],
  ["empty object", {}],
  ["empty array", []],
  ["nested", { a: [{ b: [1] }] }],
];
for (const [name, context] of metadata)
  test(`projection/normalization: ${name}`, () => {
    const node = withJSONYMeta(json4y({ a: [1, null] }), { context });
    assert.equal(normalizeJSONY(normalizeJSONY(node)), node);
    assert.deepEqual(wire(node).$m.context, context);
    assert.deepEqual(y4json(json4y(y4json(node))), { a: [1, null] });
    assert.deepEqual(node.$m.context, context);
  });
