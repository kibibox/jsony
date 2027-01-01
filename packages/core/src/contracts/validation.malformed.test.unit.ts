// FILE: packages/core/src/contracts/validation.malformed.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { isJSONY, type JSONValue, type JSONYInput, js4y, json4y, normalizeJSONY } from "../index.ts";
import { bad } from "../test-support.ts";

const malformed: [string, unknown, RegExp][] = [
  ["missing meta", {}, /missing/],
  ["null meta", { $m: null }, /malformed/],
  ["array meta", { $m: [] }, /malformed/],
  ["missing type", { $m: {} }, /structural/],
  ["unknown type", { $m: { type: "date" }, $v: "x" }, /structural/],
  ["object array payload", { $m: { type: "object" }, $a: [] }, /reserved/],
  ["object primitive payload", { $m: { type: "object" }, $v: 0 }, /reserved/],
  ["missing array payload", { $m: { type: "array" } }, /requires/],
  ["nonarray payload", { $m: { type: "array" }, $a: {} }, /requires/],
  ["raw array child", { $m: { type: "array" }, $a: [1] }, /canonical/],
  ["raw object child", { $m: { type: "object" }, a: 1 }, /canonical/],
  ["missing primitive", { $m: { type: "string" } }, /mismatch/],
  ["number string", { $m: { type: "number" }, $v: "1" }, /mismatch/],
  ["boolean number", { $m: { type: "boolean" }, $v: 0 }, /mismatch/],
  ["null undefined", { $m: { type: "null" }, $v: undefined }, /mismatch/],
  ["infinite number", { $m: { type: "number" }, $v: Infinity }, /mismatch/],
  ["reference number", { $m: { type: "reference" }, $v: 2 }, /anchor/],
  ["reference blank", { $m: { type: "reference" }, $v: " " }, /anchor/],
  ["invalid exact", { $m: { type: "null", exact: [] }, $v: null }, /anchor/],
  ["id on primitive", { $m: { type: "null", id: "a" }, $v: null }, /container/],
  ["local false", { $m: { type: "reference", local: false }, $v: "a" }, /local/],
  ["local on object", { $m: { type: "object", local: true } }, /local/],
  ["invalid extended token", { $m: { type: "string", jsNumber: true }, $v: "infinity" }, /extended/],
  ["extended flag false", { $m: { type: "string", jsNumber: false }, $v: "NaN" }, /extended/],
  ["nested malformed", { $m: { type: "object" }, a: { $m: { type: "array" }, $a: [{}] } }, /\$\.a/],
  ["extra primitive field", { $m: { type: "null" }, $v: null, extra: 1 }, /unexpected/],
  ["undefined metadata", { $m: { type: "null", context: undefined }, $v: null }, /finite JSON/],
];
for (const [name, value, pattern] of malformed)
  test(`validation: ${name}`, () => {
    bad(value, pattern);
    assert.equal(isJSONY(value), false);
    if (value && Object.hasOwn(value, "$m"))
      assert.throws(() => normalizeJSONY(value as JSONYInput), pattern);
  });
for (const key of ["$m", "$a", "$v", "$anything", "$"])
  test(`reserved namespace: ${key}`, () => {
    for (const value of [{ [key]: 1 }, { a: { [key]: 1 } }, [{ [key]: 1 }]]) {
      assert.throws(() => json4y(value as JSONValue), /reserved/);
      assert.throws(() => js4y(value), /reserved/);
    }
  });
test("validation never invokes node or metadata getters", () => {
  let calls = 0;
  const node = Object.defineProperty({}, "$m", {
    enumerable: true,
    get() {
      calls++;
      return { type: "null" };
    },
  });
  bad(node, /data properties/);
  assert.equal(calls, 0);
  const meta = Object.defineProperty({ type: "null" }, "x", {
    enumerable: true,
    get() {
      calls++;
      return 1;
    },
  });
  bad({ $m: meta, $v: null }, /data properties/);
  assert.equal(calls, 0);
});
