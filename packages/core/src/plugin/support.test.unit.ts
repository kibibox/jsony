// FILE: packages/core/src/plugin/support.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { json4y, y4json } from "../index.ts";
import { encodeFields, fields, hasCustomKeys, read } from "./support.ts";

test("plugin field helper requires explicit graph context", () =>
  assert.throws(() => encodeFields("test", { a: 1 }), /context/));
test("field helper delegates children and retains canonical object shape", () => {
  let calls = 0;
  const node = encodeFields(
    "test",
    { a: 1 },
    {
      encode: (value) => {
        calls++;
        return json4y(value as number);
      },
    },
  );
  assert.equal(calls, 1);
  fields(node, ["a"]);
  assert.equal(read(node, "a", { decode: y4json }), 1);
  assert.equal(node.$m.plugin, "test");
});
test("field validation rejects missing, extra and non-object envelopes", () => {
  assert.throws(() => fields(json4y({ a: 1 }), ["b"]), /fields/);
  assert.throws(() => fields(json4y({ a: 1, b: 2 }), ["a"]), /fields/);
  assert.throws(() => fields(json4y([1]), ["a"]), /fields/);
});

test("typed view key checks reject hidden, symbolic and shadowing fields", () => {
  for (const C of [
    Int8Array,
    Uint8Array,
    Uint8ClampedArray,
    Int16Array,
    Uint16Array,
    Int32Array,
    Uint32Array,
    Float32Array,
    Float64Array,
    BigInt64Array,
    BigUint64Array,
  ]) {
    for (const size of [0, 8]) {
      assert.equal(hasCustomKeys(new C(size)), false);
      for (const key of ["hidden", Symbol(), "length", "01"]) {
        const view = new C(size);
        Object.defineProperty(view, key, { value: size + 1 });
        assert.equal(hasCustomKeys(view), true);
      }
    }
  }
});
