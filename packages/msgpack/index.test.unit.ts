// FILE: packages/msgpack/index.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { MessagePack } from "./index.ts";
import { encode, decode } from "@msgpack/msgpack";
import { Packr } from "msgpackr";
import { dictionary } from "@kibibox/jsony/dictionary";
test("independent standard MessagePack", () => {
  const x = { a: [1, true, null, "λ", 1.5] };
  assert.deepEqual(decode(MessagePack.encode(x)), x);
  assert.deepEqual(MessagePack.decode(encode(x)), x);
  for (const hex of ["81a161", "82a16101a16102", "c100", "c7017201", "d4ff01", "ddffffffff", "a1ff", "0102"])
    assert.throws(() => MessagePack.decode(Buffer.from(hex, "hex")));
});
test("physical integer key remains distinct from numeric strings", async () => {
  const d = await dictionary(["name"]);
  const c = MessagePack.create({ dictionary: d });
  const p = new Packr({ mapsAsObjects: false, useRecords: false });
  const obj = p.unpack(c.encode({ name: "a", "0": "b" }));
  const header = obj.get("$J");
  assert.equal(header[3].get(0), "a");
  assert.equal(header[3].get("0"), "b");
  header[3].set(9, 1);
  assert.throws(() => c.decode(p.pack(obj)), { code: "JSONY_DICTIONARY_INVALID_IDENTIFIER" });
});
test("decoding keeps the decoder cache off caller-owned views", () => {
  const wire = MessagePack.encode(1.5);
  const backing = new Uint8Array(wire.length + 4);
  backing.set(wire, 2);
  const input = backing.subarray(2, 2 + wire.length);
  assert.equal(MessagePack.decode(input), 1.5);
  assert(!Object.hasOwn(input, "dataView"));
  Object.preventExtensions(input);
  assert.equal(MessagePack.decode(input), 1.5);
  const decorated = Object.assign(wire, { dataView: new DataView(new ArrayBuffer(wire.length)) });
  assert.equal(MessagePack.decode(decorated), 1.5);
});
