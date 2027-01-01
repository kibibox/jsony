// FILE: scripts/equivalence.ts
import { JSONY as J } from "@kibibox/jsony";
import { JSONY as annotated } from "@kibibox/jsony/native";
import { dictionary } from "@kibibox/jsony/dictionary";
import { CBOR } from "@kibibox/jsony-cbor";
import { MessagePack } from "@kibibox/jsony-msgpack";
import { BSON } from "@kibibox/jsony-bson";
import { graph, tagged, schema, knownDate, check } from "./references.ts";
import { serialize, deserialize, EJSON } from "bson";
import * as cborg from "cborg";
import { Packr } from "msgpackr";
import * as v8 from "node:v8";
import * as devalue from "devalue";
import * as flatted from "flatted";
import superjson from "superjson";
import { gzipSync } from "node:zlib";
import os from "node:os";
import fs from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { toJSON, fromJSON } from "seroval";
import { compressed, publishResults } from "./campaign.ts";
const website = process.argv.includes("--website");
if (website && (process.env.ONLY || process.env.LIBS || process.env.JSONY_BASELINE))
  throw Error("Remove benchmark filters");
const rows = Array.from({ length: 1000 }, (_, id) => ({ id, title: "Item " + id, active: id % 2 === 0 }));
const date = (r: (typeof rows)[number]) => ({ ...r, when: new Date(r.id) });
const big = (r: (typeof rows)[number]) => ({ ...date(r), big: 2n ** 70n + BigInt(r.id) });
const shared = { nested: [1, 2] },
  self: { self?: unknown } = {},
  mutual: { peer?: unknown } = {},
  circle: unknown[] = [],
  map = new Map(),
  set = new Set();
self.self = self;
mutual.peer = { peer: mutual };
circle.push(circle);
map.set(map, set);
set.add(map);
const buf = new ArrayBuffer(32);
function randomBytes(length: number) {
  let seed = 71;
  return Uint8Array.from({ length }, () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 24);
}
const bytes = randomBytes(8192);
const sharedDate = new Date(3);
const baseline = process.env.JSONY_BASELINE;
const previous: typeof J | undefined = baseline
  ? (await import(pathToFileURL(baseline).href)).JSONY
  : undefined;
const current = J.create({ views: "full" });
const before = previous?.create({ views: "full" });
const fixtures = {
  A: {
    ...(website
      ? { ten: Array.from({ length: 10000 }, (_, id) => ({ id, title: "Item " + id, active: id % 2 === 0 })) }
      : {}),
    primitive: 42,
    small: rows[1],
    nested: { items: rows.slice(0, 10), state: [true, null, 1, "a"] },
    large: Object.fromEntries(rows.map((r) => [r.title, r.active])),
    rows,
  },
  B: {
    ...(website
      ? {
          missing: { field: undefined },
          regexp: Object.assign(/hello/gi, { lastIndex: 2 }),
          big10: rows.map((r) => (r.id < 10 ? { ...r, big: 2n ** 70n } : r)),
          big100: rows.map((r) => (r.id < 100 ? { ...r, big: 2n ** 70n } : r)),
        }
      : {}),
    ...(before || website
      ? {
          bigOnly: rows.map((r) => ({ ...r, big: 2n ** 70n + BigInt(r.id) })),
          sharedDate: rows.map((r) => ({ ...r, when: sharedDate })),
          widths: [0n, 1n, -1n, 2n ** 53n + 1n, 2n ** 64n - 1n, -(2n ** 127n), 2n ** 1024n - 1n, 2n ** 8192n],
        }
      : {}),
    one: { when: new Date(1), text: new Date(1).toISOString() },
    dates: rows.map(date),
    big: rows.map(big),
    optional: rows.map((r) => (r.active ? { ...big(r), extra: undefined } : big(r))),
    numbers: [NaN, -0, Infinity, -Infinity],
    collections: [new Map([[1, new Set([1])]]), new Set()],
    mixed: rows.slice(0, 100).map((r) => ({
      ...big(r),
      value: -0,
      extra: undefined,
      tags: new Set([1]),
      data: new Map([[1, new Uint8Array([1, 2])]]),
    })),
    ...Object.fromEntries(
      [1, 10, 50, 100, 250, 500, 1000].map((n) => ["per" + n, rows.map((r) => (r.id < n ? date(r) : r))]),
    ),
  },
  C: {
    ...(website ? { sharedBinary: { a: bytes, b: bytes } } : {}),
    shared: { a: shared, b: shared },
    branches: { a: { shared }, b: [shared] },
    self,
    mutual,
    circle,
    map,
    deep: rows.slice(0, 60).reduce<unknown>((v) => ({ v }), shared),
    connected: rows.slice(0, 100).map((r) => ({ r, shared, self, when: new Date(42) })),
  },
  D: {
    ...(website
      ? {
          view: new DataView(buf, 2),
          words: new Uint16Array([1, 65535]),
          floats: new Float64Array([1.25, -1]),
        }
      : {}),
    ...Object.fromEntries(
      [32, 1024, 65536, 1048576]
        .filter((n) => website || process.env.ONLY?.split(",").includes("u" + n))
        .map((n) => ["u" + n, randomBytes(n)]),
    ),
    bytes,
    zeros: new Uint8Array(8192),
    compressed: new Uint8Array(gzipSync(JSON.stringify(rows))),
    structured: new Uint8Array(new Uint32Array(rows.map((r) => r.id)).buffer),
    buffer: Buffer.alloc(16),
    backing: buf,
    views: [
      new DataView(buf, 2),
      new Int8Array(buf),
      new Uint16Array(buf),
      new Uint32Array(buf),
      new Float32Array(buf),
      new Float64Array(buf),
      new BigInt64Array(buf),
    ],
    repeated: { self, a: bytes, b: bytes },
  },
};
const groups = website
  ? { ...fixtures, F: { rows, big: fixtures.B.big, connected: fixtures.C.connected, bytes } }
  : fixtures;
type Wire = string | Uint8Array;
type Candidate = [(value: unknown) => Wire, { decode(wire: Wire): unknown }["decode"]];
const pair = (c: { stringify(value: unknown): string; parse(text: string): unknown }): Candidate => [
  (x) => c.stringify(x),
  (s: string) => c.parse(s),
];
const binary = (c: { encode(value: unknown): Uint8Array; decode(bytes: Uint8Array): unknown }): Candidate => [
  (x) => c.encode(x),
  (s: Uint8Array) => c.decode(s),
];
const pack = new Packr({ useRecords: false, variableMapSize: true });
const base: Record<string, Candidate> = {
  ...(website
    ? {
        seroval: [
          (x: unknown) => JSON.stringify(toJSON(x)),
          (s: string) => fromJSON(JSON.parse(s)),
        ] as Candidate,
      }
    : {}),
  JSON: pair(JSON),
  ...(before ? { Before: pair(before) } : {}),
  JSONY: pair(current),
  annotated: pair(annotated),
  superjson: pair(superjson),
  devalue: pair(devalue),
  flatted: pair(flatted),
  EJSON: pair(EJSON),
  V8: [v8.serialize, v8.deserialize as (b: Uint8Array) => unknown],
  cborg: binary(cborg),
  msgpackr: [(x) => pack.pack(x), (b: Uint8Array) => pack.unpack(b)],
  mongodb: [(x) => serialize({ data: x }), (b: Uint8Array) => deserialize(b).data],
  tagged: tagged(["date", "big", "void", "num", "map", "bytes"]),
};
const dicts: Record<string, Candidate> = {};
for (const n of [17, 32, 65, 128, 256, 1000]) {
  const d = await dictionary([
    "id",
    "title",
    "active",
    ...Array.from({ length: n - 3 }, (_, i) => "property" + i),
  ]);
  for (const [name, c] of Object.entries({ CBOR, MessagePack, BSON })) {
    if (n === 17) base[name] = binary(c.create({ views: "full" }));
    dicts[name + n] = binary(c.create({ dictionary: d }));
    dicts[name + n + "ext"] = binary(c.create({ dictionary: d, external: d.fingerprint }));
  }
}
interface Result {
  category: string;
  name: string;
  lib: string;
  status: string;
  reason?: string;
  bytes?: number;
  gzip?: number;
  brotli?: number;
  raw?: number[][];
  stats?: { median: number; mean: number; p95: number; sd: number; ops: number }[];
}
const results: Result[] = [];
const samples = website ? 21 : Number(process.env.SAMPLES ?? 7);
const measure = (f: () => unknown) => {
  const t = performance.now();
  f();
  return performance.now() - t;
};
for (const [category, group] of Object.entries(groups))
  for (const [name, x] of Object.entries(group)) {
    if (process.env.ONLY && !process.env.ONLY.split(",").includes(name)) continue;
    if (before && name !== "buffer") {
      const original = before.stringify(x);
      const optimized = current.stringify(x);
      assert.equal(optimized, original, name);
      check(x, before.parse(optimized));
      check(x, current.parse(original));
    }
    const candidates: Record<string, Candidate> = {
      ...base,
      ...(name === "rows" ? dicts : {}),
      ...(category === "C" ? { graph } : {}),
      ...(category === "D" ? { base64: tagged(["bytes"]), array: tagged(["bytes"], true) } : {}),
      ...(["one", "dates"].includes(name) ? { knownDate } : {}),
      ...(name === "big" ? { schema } : {}),
      ...(category === "B" && !["mixed"].includes(name)
        ? {
            targeted: tagged(
              {
                numbers: ["num"],
                collections: ["map"],
                big: ["date", "big"],
                optional: ["date", "big", "void"],
              }[name] ?? ["date"],
            ),
          }
        : {}),
    };
    const active = [];
    for (const [lib, [enc, dec]] of Object.entries(candidates)) {
      if (
        website &&
        !(
          category === "F"
            ? ["CBOR", "MessagePack", "BSON", "cborg", "msgpackr", "mongodb"]
            : [
                "JSONY",
                "seroval",
                "superjson",
                "devalue",
                "JSON",
                "V8",
                "flatted",
                "knownDate",
                "schema",
                "tagged",
                "graph",
              ]
        ).includes(lib)
      )
        continue;
      if (process.env.LIBS && !process.env.LIBS.split(",").includes(lib)) continue;
      const r: Result = { category, name, lib, status: "NOT TESTED" };
      results.push(r);
      if (website && name === "u1048576" && ["JSON", "flatted"].includes(lib)) continue;
      try {
        const wire = enc(x),
          out = dec(wire);
        r.bytes = typeof wire === "string" ? Buffer.byteLength(wire) : wire.byteLength;
        if (!website) r.gzip = gzipSync(wire).length;
        try {
          check(x, out);
        } catch {
          r.status = "LOSSY";
          continue;
        }
        r.status =
          ["schema", "knownDate", "targeted", "graph", "base64", "array", "tagged"].includes(lib) ||
          lib.endsWith("ext")
            ? "EQUIVALENT UNDER DOCUMENTED PROFILE"
            : "FULLY EQUIVALENT";
        if (website) Object.assign(r, compressed(wire));
        const round = () => dec(enc(x));
        round();
        round();
        r.raw = [];
        active.push(() => {
          const m = process.memoryUsage();
          const times = [measure(() => enc(x)), measure(() => dec(wire)), measure(round)];
          const after = process.memoryUsage();
          r.raw!.push([...times, after.heapUsed - m.heapUsed, after.rss, after.external, after.arrayBuffers]);
        });
      } catch (e) {
        if (!(e instanceof Error)) throw e;
        r.status =
          /circular|unsupported|cannot serialize|bigint|cyclic|not supported|recursion|stack size/i.test(
            e.message,
          )
            ? "UNSUPPORTED"
            : "FAILED";
        r.reason = e.message.slice(0, 100);
        if (website && r.status === "FAILED") console.warn(name, lib, r.reason);
      }
    }
    for (let i = 0; i < samples; i++)
      for (let j = 0; j < active.length; j++) active[(i + j) % active.length]!();
  }
for (const r of results)
  if (r.raw)
    r.stats = [0, 1, 2].map((i) => {
      const x = r.raw!.map((a) => a[i]!).sort((a, b) => a - b),
        mean = x.reduce((a, b) => a + b) / samples,
        median = x[Math.floor(samples / 2)]!;
      return {
        median,
        mean,
        p95: x[Math.ceil(samples * 0.95) - 1]!,
        sd: Math.sqrt(x.reduce((a, b) => a + (b - mean) ** 2, 0) / samples),
        ops: 1000 / median,
      };
    });
if (website) publishResults(results, samples);
else
  console.log(
    JSON.stringify({
      cpu: os.cpus()[0]!.model,
      os: os.version(),
      arch: os.arch(),
      node: process.version,
      seed: 71,
      samples,
      lock: createHash("sha256").update(fs.readFileSync("package-lock.json")).digest("hex"),
      results,
    }),
  );
