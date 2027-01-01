// FILE: examples/storage.ts
import { JSONY as J, withJSONYMeta, y4js } from "@kibibox/jsony";
import { CBOR } from "@kibibox/jsony-cbor";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
const data = {
  title: "Coffee",
  price: 4.5,
  active: true,
  when: new Date(42),
  id: 2n ** 80n,
  extra: undefined,
};
const record = { format: "jsony-compact/1", data };
function restore(value: unknown) {
  assert(value && typeof value === "object" && "format" in value && "data" in value);
  if (value?.format !== "jsony-compact/1") throw Error("Unsupported format");
  return value.data;
}
if (process.argv[2]) {
  const dir = process.argv[2];
  assert.deepEqual(restore(J.parse(readFileSync(dir + "/snapshot.json", "utf8"))), data);
  assert.deepEqual(restore(CBOR.decode(readFileSync(dir + "/snapshot.cbor"))), data);
  const seq = readFileSync(dir + "/records.cborseq");
  assert.deepEqual([...CBOR.sequence(seq)].map(restore), [data, data]);
  assert.throws(() => [...CBOR.sequence(seq.subarray(0, -1))]);
  assert.throws(() => restore({ format: "jsony-compact/2" }));
} else {
  const dir = mkdtempSync(tmpdir() + "/jsony-");
  try {
    writeFileSync(dir + "/snapshot.json", J.stringify(record));
    const bytes = CBOR.encode(record);
    writeFileSync(dir + "/snapshot.cbor", bytes);
    writeFileSync(dir + "/records.cborseq", Buffer.concat([bytes, bytes]));
    execFileSync(process.execPath, [import.meta.filename, dir]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const codec = J.create({ prefix: "@" });
  const query = { $gt: 1n, $m: null };
  assert.deepEqual(codec.decode(codec.encode(query)), query);
  const price = withJSONYMeta(4.5, { currency: "USD" });
  assert.deepEqual(codec.annotate(codec.compact(price)), price);
  assert.equal(y4js(J.document.parse('{"$m":{"type":"number"},"$v":42}')), 42);
  assert.equal(J.stringify([1, 2, 3]), JSON.stringify([1, 2, 3]));
  const graph = { ...data, map: new Map(), set: new Set(), bytes: new Uint8Array([42]) };
  graph.map.set(graph, graph.set);
  graph.set.add(graph);
  for (const c of [J, CBOR]) {
    const copy = (c === J ? J.decode(J.encode(graph)) : CBOR.decode(CBOR.encode(graph))) as typeof graph;
    assert(copy.map.get(copy).has(copy));
    assert.equal(copy.bytes[0], 42);
  }
  console.log("PASS compact, CBOR, file and process examples");
}
