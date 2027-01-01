// FILE: scripts/transport.ts
import { JSONY, withJSONYMeta } from "@kibibox/jsony";
import { CBOR } from "@kibibox/jsony-cbor";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
const dir = mkdtempSync(tmpdir() + "/jsony-timing-"),
  file = dir + "/records";
try {
  const data = Array.from({ length: 1000 }, (_, id) => ({ id, title: "Item " + id, active: id % 2 === 0 }));
  const alt = JSONY.create({ prefix: "@" });
  const price = withJSONYMeta(4.5, { currency: "USD" });
  const report: Record<string, unknown> = {};
  function measure<T, W extends string | Uint8Array>(
    name: string,
    input: T,
    write: (x: T) => W,
    read: (wire: W) => unknown,
  ) {
    assert.deepEqual(read(write(input)), input);
    const timings: number[][] = [];
    for (let i = 0; i < 31; i++) {
      const t = performance.now(),
        encoded = write(input),
        u = performance.now();
      writeFileSync(file, encoded);
      const v = performance.now(),
        bytes = readFileSync(file, typeof encoded === "string" ? "utf8" : undefined),
        w = performance.now();
      const copy = read(bytes as W),
        z = performance.now();
      assert.deepEqual(copy, input);
      timings.push([u - t, v - u, w - v, z - w]);
    }
    report[name] = {
      bytes: readFileSync(file).length,
      columns: ["encode", "write", "read", "restore"],
      medianMs: timings[0]!.map((_, i) => timings.map((x) => x[i]!).sort((a, b) => a - b)[15]),
      timings,
    };
  }
  measure("compact", data, JSONY.stringify, JSONY.parse);
  measure("binary", data, CBOR.encode, CBOR.decode);
  measure("notation", { $gt: 42n, when: new Date(0) }, alt.stringify, alt.parse);
  measure(
    "metadata",
    price,
    (x) => JSON.stringify(JSONY.compact(x)),
    (text) => JSONY.annotate(JSON.parse(text)),
  );
  measure("metadataCBOR", price, CBOR.encodeDocument, CBOR.decodeDocument);
  measure(
    "sequence",
    data,
    (values) => Buffer.concat(values.map((x) => CBOR.encode(x))),
    (bytes) => Array.from(CBOR.sequence(bytes)),
  );
  console.log(JSON.stringify(report));
} finally {
  rmSync(dir, { recursive: true, force: true });
}
