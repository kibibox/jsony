// FILE: scripts/mutations.ts
import assert from "node:assert/strict";
import { dictionary, importDictionary } from "@kibibox/jsony/dictionary";
import { JSONY } from "@kibibox/jsony";
import { CBOR } from "@kibibox/jsony-cbor";
import { BSON } from "@kibibox/jsony-bson";
import { MessagePack } from "@kibibox/jsony-msgpack";
import { encode, decode } from "cborg";
const d = await dictionary(["name", "active"]),
  m = d.manifest(),
  results: { name: string; status: string }[] = [];
async function mutant(
  name: string,
  run: () => unknown,
  oracle: (value: unknown) => void,
  expected: (e: Error & { code?: string }) => boolean | undefined,
) {
  let status = "survived";
  try {
    const x = await run();
    try {
      oracle(x);
    } catch (e) {
      if (!(e instanceof assert.AssertionError)) throw e;
      status = "oracle";
    }
  } catch (e) {
    if (!(e instanceof Error) || !expected(e)) throw e;
    status = "rejected";
  }
  results.push({ name, status });
}
for (const [label, change] of Object.entries({
  swap: { properties: ["active", "name"] },
  removed: { properties: ["name"] },
  fingerprint: { fingerprint: "0".repeat(64) },
  version: { format: 9 },
}))
  await mutant(
    label,
    () => importDictionary({ ...m, ...change }),
    () => {},
    (e) => e.code?.startsWith("JSONY_DICTIONARY_"),
  );
const c = CBOR.create({ dictionary: d }),
  record = { name: "Ada", active: true, other: 1 };
const wire = c.encode(record);
for (const [name, change] of Object.entries<(o: Map<string | number, unknown>) => void>({
  drop: (o) => o.delete("other"),
  order: (o) => {
    const x = o.get(0);
    o.delete(0);
    o.set(0, x);
  },
  unknown: (o) => o.set(7, "unknown"),
  swapIds: (o) => {
    const a = o.get(0);
    o.set(0, o.get(1));
    o.set(1, a);
  },
})) {
  await mutant(
    name,
    () => {
      const h = decode(wire, { useMaps: true });
      change(h.get("$J")[3]);
      return c.decode(encode(h, { mapSorter: () => 0 }));
    },
    (x) => {
      assert.deepEqual(x, record);
      assert.deepEqual(Object.keys(x), Object.keys(record));
    },
    (e) => name === "unknown" && e.code === "JSONY_DICTIONARY_INVALID_IDENTIFIER",
  );
}
const obj: { self?: unknown } = {};
obj.self = obj;
const view = new Uint8Array(new ArrayBuffer(12), 4, 4);
type Mutation = [string, unknown, (wire: unknown) => unknown, (decoded: unknown) => void];
const mutations: Mutation[] = [
  ["negative zero", -0, () => 0, (x) => assert(Object.is(x, -0))],
  ["undefined", { x: undefined }, () => ({}), (x) => assert(Object.hasOwn(x as object, "x"))],
  ["BigInt", 2n ** 100n, (x) => ({ ...(x as object), $v: "1" }), (x) => assert.equal(x, 2n ** 100n)],
  [
    "date metadata",
    new Date(42),
    (x) => {
      delete (x as { $m?: unknown }).$m;
      return x;
    },
    (x) => assert(x instanceof Date),
  ],
  [
    "reference",
    obj,
    (x) => {
      (x as { self: { $v: string } }).self.$v = "invalid";
      return x;
    },
    (x) => assert.equal((x as typeof obj).self, x),
  ],
  [
    "offset",
    view,
    (x) => {
      (x as { byteOffset: number }).byteOffset = 3;
      return x;
    },
    (x) => assert.equal((x as Uint8Array).byteOffset, 4),
  ],
];
for (const [name, value, mutate, oracle] of mutations)
  await mutant(
    name,
    () => JSONY.decode(mutate(JSONY.create({ views: "full" }).encode(value))),
    oracle,
    (e) => name === "reference" && /dangling/.test(e.message),
  );
for (const wrong of [MessagePack, BSON])
  await mutant(
    "codec " + wrong.id,
    () => wrong.decode(wire),
    (x) => assert.deepEqual(x, record),
    (e) => e instanceof Error,
  );
await mutant(
  "metadata collision",
  () => JSONY.encode({ $m: { type: "object" } }),
  () => {},
  (e) => /reserved/.test(e.message),
);
console.log(JSON.stringify(results));
assert(results.every((r) => r.status !== "survived"));
