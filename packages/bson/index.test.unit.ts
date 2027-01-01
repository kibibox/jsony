// FILE: packages/bson/index.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { BSON } from "./index.ts";
import { serialize, deserialize, Binary, ObjectId } from "bson";
import { dictionary } from "@kibibox/jsony/dictionary";
test("BSON document vector and rejected subtypes", () => {
  const x = { a: 1 };
  assert.equal(Buffer.from(BSON.encode(x)).toString("hex"), "0c0000001061000100000000");
  assert.deepEqual(BSON.decode(serialize(x)), x);
  assert.deepEqual(deserialize(BSON.encode(x)), x);
  assert.throws(() => BSON.encode({ "a\0b": 1 }));
  for (const v of [new Binary(new Uint8Array([3]), 128), new ObjectId()])
    assert.throws(() => BSON.decode(serialize({ v })));
});
test("BSON string dictionary keys and invalid identifiers", async () => {
  const d = await dictionary(["name"]);
  const c = BSON.create({ dictionary: d });
  const x = deserialize(c.encode({ name: "a", "0": "b" }));
  assert.equal(x.$J[3]["~0"], "a");
  assert.equal(x.$J[3]["0"], "b");
  x.$J[3]["~9"] = 2;
  assert.throws(() => c.decode(serialize(x)), { code: "JSONY_DICTIONARY_INVALID_IDENTIFIER" });
});
