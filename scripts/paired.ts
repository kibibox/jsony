// FILE: scripts/paired.ts
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { check } from "./references.ts";
interface Codec {
  encode(x: unknown): Uint8Array;
  decode(b: Uint8Array): unknown;
  stringify(x: unknown): string;
  parse(t: string): unknown;
}
const revisions: Record<string, Codec>[] = [];
if (!process.argv[2]) throw Error("Supply a built reference checkout");
for (const root of [process.argv[2], "."]) {
  const req = createRequire(resolve(root, "run.ts"));
  const use = (name: string) => import(req.resolve("@kibibox/jsony" + name));
  const d = await (await use("/dictionary")).dictionary(["id", "title", "active"]);
  const codecs: Record<string, Codec> = { JSONY: (await use("")).JSONY };
  for (const [id, name] of Object.entries({ cbor: "CBOR", msgpack: "MessagePack", bson: "BSON" })) {
    const c = (await use("-" + id))[name];
    codecs[name] = c;
    codecs[name + "Dict"] = c.create({ dictionary: d });
  }
  revisions.push(codecs);
}
const rows = Array.from({ length: 1000 }, (_, id) => ({ id, title: "Item " + id, active: id % 2 === 0 }));
const fixtures = {
  rows,
  dates: rows.slice(0, 100).map((r) => ({ ...r, when: new Date(r.id) })),
  sparse: rows.map((r) => (r.id % 100 ? r : { ...r, when: new Date(r.id) })),
};
const result: { name: string; lib: string; rev: number; raw: number[][]; median?: number[] }[] = [];
for (const [name, x] of Object.entries(fixtures))
  for (const lib of Object.keys(revisions[0]!)) {
    const runs = revisions.map((all, rev) => {
      const c = all[lib]!,
        enc = lib === "JSONY" ? c.stringify : c.encode,
        dec: { read(w: string | Uint8Array): unknown }["read"] = lib === "JSONY" ? c.parse : c.decode,
        wire = enc(x);
      check(x, dec(wire));
      const raw: number[][] = [];
      result.push({ name, lib, rev, raw });
      return () => {
        const sample = [];
        for (const f of [() => enc(x), () => dec(wire), () => dec(enc(x))]) {
          const start = performance.now();
          for (let n = 0; n < 3; n++) f();
          sample.push((performance.now() - start) / 3);
        }
        raw.push(sample);
      };
    });
    for (let i = 0; i < 18; i++) {
      runs[i % 2]!();
      runs[1 - (i % 2)]!();
    }
  }
for (const r of result)
  r.median = [0, 1, 2].map(
    (i) =>
      r.raw
        .slice(3)
        .map((a) => a[i]!)
        .sort((a, b) => a - b)[7]!,
  );
console.log(JSON.stringify(result));
