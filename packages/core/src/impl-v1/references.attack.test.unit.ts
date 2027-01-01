// FILE: packages/core/src/impl-v1/references.attack.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import {
  type JSONYNode,
  json4y,
  normalizeJSONY,
  validateJSONY,
  withJSONYMeta,
  y4js,
  y4json,
} from "../index.ts";

for (const anchor of [
  "urn:example:allowed-by:pin",
  "https://host.invalid/private",
  "file:///etc/passwd",
  "javascript:throw 1",
  "__proto__",
  "n1",
  "\u0000",
  "锚点",
  "x".repeat(100000),
])
  test(`anchor is opaque ${JSON.stringify(anchor.slice(0, 40))}`, () => {
    const reference: JSONYNode = { $m: { type: "reference", exact: "test" }, $v: anchor };
    validateJSONY(reference);
    assert.equal(normalizeJSONY(reference), reference);
    assert.equal((withJSONYMeta(reference, { context: { page: 1 } }) as { $v: string }).$v, anchor);
    assert.equal(y4json(json4y(anchor)), anchor);
    assert.throws(() => y4json(reference), /projection/);
    assert.throws(() => y4js(reference), /resolver/);
  });
for (const form of ["object", "array"] as const)
  for (const position of ["first", "middle", "last"])
    test(`strict projection never erases ${form} ${position} reference`, () => {
      const ref: JSONYNode = { $m: { type: "reference" }, $v: "opaque" };
      const items = [json4y(1), json4y(2), json4y(3)];
      items[{ first: 0, middle: 1, last: 2 }[position] ?? 0] = ref;
      const doc: JSONYNode =
        form === "array"
          ? { $m: { type: "array" }, $a: items }
          : (Object.fromEntries([
              ["$m", { type: "object" }],
              ...items.map((v, i) => [String(i), v]),
            ]) as JSONYNode);
      assert.throws(() => y4json(doc), /projection/);
    });
test("local anchors are document-scoped, even after successful prior resolution", () => {
  assert.deepEqual(y4js({ $m: { type: "object", id: "n1" } }), {});
  assert.throws(() => y4js({ $m: { type: "reference", local: true }, $v: "n1" }), /dangling/);
});
