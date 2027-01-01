// FILE: packages/core/src/impl-v1/aware.factories.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONYNode, type JSONYPlugin, js4y, json4y, withJSONYMeta, y4js } from "../index.ts";

// A concrete test-only factory. Core intentionally has no registry or class allocator.
const datePlugin: JSONYPlugin = {
  name: "Date",
  accepts: (v) => v instanceof Date,
  toJSONY: (v) => withJSONYMeta(json4y((v as Date).toISOString()), { exact: "js:Date" }),
};
function restoreDate(node: JSONYNode): Date {
  if (node.$m.exact !== "js:Date") throw new TypeError("unregistered exact");
  const value = y4js(node);
  if (typeof value !== "string") throw new TypeError("invalid Date payload");
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new TypeError("invalid Date payload");
  return date;
}
test("factory seam: application restores registered exact", () => {
  const date = new Date(0);
  assert.equal(restoreDate(js4y(date, { plugins: [datePlugin] })).getTime(), 0);
});
test("factory seam: core exact metadata does not invoke factories", () => {
  const y = js4y(new Date(0), { plugins: [datePlugin] });
  assert.equal(y4js(y), "1970-01-01T00:00:00.000Z");
  assert.throws(() => restoreDate(withJSONYMeta("x", { exact: "other" })), /unregistered/);
});
test("factory seam: malformed semantic payload is rejected by application", () => {
  for (const value of ["not a date", 1])
    assert.throws(() => restoreDate(withJSONYMeta(json4y(value), { exact: "js:Date" })), /invalid Date/);
});
