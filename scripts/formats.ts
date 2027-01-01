// FILE: scripts/formats.ts
import { JSONY } from "@kibibox/jsony";
import { trainDictionary, dictionary, importDictionary } from "@kibibox/jsony/dictionary";
import { CBOR } from "@kibibox/jsony-cbor";
import { MessagePack } from "@kibibox/jsony-msgpack";
import { BSON } from "@kibibox/jsony-bson";
import { Packr } from "msgpackr";
import * as bson from "bson";
import * as cborg from "cborg";
import { serialize, deserialize } from "node:v8";
import { createHash } from "node:crypto";
import os from "node:os";
import assert from "node:assert/strict";
import * as z from "node:zlib";
import fs from "node:fs";
const quick = process.argv.includes("--quick");
const now = () => performance.now(),
  median = (a: number[]) => [...a].sort((a, b) => a - b)[a.length >> 1];
const fields = Array.from({ length: 1000 }, (_, i) => "propertyIdentifier" + String(i).padStart(4, "0"));
let seed = 42135;
function value() {
  let s = "";
  for (let i = 0; i < 14; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    s += String.fromCharCode(97 + ((seed >>> 16) % 26));
  }
  return s;
}
const example = (n: number, hit = 24) =>
  Object.fromEntries(
    Array.from({ length: 24 }, (_, i) => [
      i < hit ? fields[(n * 31 + i) % 1000] : "unrecognizedIdentifier" + i,
      value(),
    ]),
  );
const data = Array.from({ length: 100 }, (_, i) => example(i));

global.gc?.();
const before = process.memoryUsage().heapUsed,
  t = now();
const d = await dictionary(fields),
  issue = now() - t;
global.gc?.();
const retained = process.memoryUsage().heapUsed - before;
const m = JSON.stringify(d.manifest()),
  cost = Buffer.byteLength(m),
  start = now();
await importDictionary(JSON.parse(m));
const registration = now() - start;
const direct = new Packr({ useRecords: false, variableMapSize: true });
type Wire = string | Uint8Array;
interface Codec {
  encode(value: object): Wire;
  decode(bytes: Wire): unknown;
}
const codecs: Record<string, Codec> = {
  JSON: { encode: JSON.stringify, decode: JSON.parse },
  compact: { encode: JSONY.stringify, decode: JSONY.parse },
  cborg,
  msgpackr: { encode: (x) => direct.pack(x), decode: (x: Uint8Array) => direct.unpack(x) },
  mongodb: { encode: bson.serialize, decode: bson.deserialize },
  v8: { encode: serialize, decode: deserialize as (bytes: Uint8Array) => unknown },
};
const adapters = [CBOR, MessagePack, BSON];
for (const c of adapters)
  Object.assign(codecs, {
    [c.id]: c,
    [c.id + ".self"]: c.create({ dictionary: d }),
    [c.id + ".external"]: c.create({ dictionary: d, external: d.fingerprint }),
  });
const result = {
  env: [os.cpus()[0]!.model, os.arch(), os.release(), os.totalmem(), process.version],
  seed: 42135,
  fixture: createHash("sha256").update(JSON.stringify(data)).digest("hex"),
  d: { cost, issue, registration, retained, fingerprint: d.fingerprint, entries: d.size },
  rows: {} as Record<string, Record<string, number | ReturnType<typeof sample>>>,
  compression: [] as { id: string; kind: string; bytes: number; timings: object; rss: number }[],
  training: [] as { policy: string; limit: number; bytes: Record<string, number> }[],
  coverage: [] as (number | string)[][],
  scale: [] as { n: number; id: string; bytes: number; ms: number; rss: number }[],
  maxRSS: 0,
};
const size = (x: Wire) => (typeof x === "string" ? Buffer.byteLength(x) : x.length);
function sample(fn: () => unknown, count = quick ? 9 : 25) {
  let sink;
  for (let i = 0; i < 5; i++) sink = fn();
  const samples = [];
  for (let i = 0; i < count; i++) {
    const a = now();
    sink = fn();
    samples.push(now() - a);
  }
  assert(sink !== undefined);
  const mean = samples.reduce((s, v) => s + v, 0) / samples.length;
  return {
    median: median(samples),
    p95: [...samples].sort((a, b) => a - b)[Math.ceil(0.95 * count) - 1],
    mean,
    ops: 1000 / mean,
    samples,
  };
}
const order = Object.entries(codecs),
  rotation = Number(process.env.ROTATE ?? 0);
for (const [id, c] of [...order.slice(rotation), ...order.slice(0, rotation)]) {
  const write = () => data.map((x) => c.encode(x));
  const start = now(),
    wire = write(),
    read = () => wire.map((x) => c.decode(x));
  const restored = read(),
    first = now() - start;
  assert.deepEqual(restored, data);
  const bytes = wire.reduce((s, x) => s + size(x), 0);
  global.gc?.();
  const heap = process.memoryUsage().heapUsed;
  const encode = sample(write),
    decode = sample(read),
    round = sample(() => write().map((x) => c.decode(x)));
  const peak = process.memoryUsage();
  global.gc?.();
  result.rows[id] = {
    bytes,
    first,
    encode,
    decode,
    round,
    heapDelta: peak.heapUsed - heap,
    retained: process.memoryUsage().heapUsed - heap,
    rss: peak.rss,
    MiBps: (bytes * round.ops) / 1048576,
  };
}
if (!quick) {
  type Filter = (b: Buffer) => Buffer;
  const compressors: Record<string, [Filter, Filter]> = {
    gzip: [z.gzipSync, z.gunzipSync],
    br: [
      (b) => z.brotliCompressSync(b, { params: { [z.constants.BROTLI_PARAM_QUALITY]: 4 } }),
      z.brotliDecompressSync,
    ],
    zstd: [z.zstdCompressSync, z.zstdDecompressSync],
  };
  for (const c of adapters) {
    for (let hit = 0; hit <= 24; hit++) {
      const x = example(0, hit);
      result.coverage.push([
        c.id,
        hit,
        c.encode(x).length,
        codecs[c.id + ".self"]!.encode(x).length,
        codecs[c.id + ".external"]!.encode(x).length,
      ]);
    }
  }
  for (const [id, c] of Object.entries(codecs)) {
    if (!["JSON", "compact", "cbor", "msgpack", "bson"].includes(id.split(".")[0]!)) continue;
    for (const [kind, records] of [
      ["single", data],
      ["batch", [data]],
      ...[128, 256, 512, 1024, 4096, 16384, 65536, 262144, 1048576, 10485760].map<[string, object[]]>((n) => [
        String(n),
        [
          {
            ...Object.fromEntries(Object.entries(example(0)).slice(0, Math.min(24, Math.floor(n / 43)))),
            body: "x".repeat(Math.max(0, n - 1024)),
          },
        ],
      ]),
    ] as [string, object[]][]) {
      const raw = records.map((x) => c.encode(x)),
        buffers = raw.map((b) => Buffer.from(b));
      const read = (b: Buffer[]) => b.map((v, i) => c.decode(typeof raw[i] === "string" ? v.toString() : v));
      assert.deepEqual(read(buffers), records);
      const bytes = buffers.reduce((s, b) => s + b.length, 0);
      const timings: Record<string, { length: number; ms: (number | undefined)[]; samples: number[][] }> = {};
      for (const [name, [zip, unzip]] of Object.entries(compressors)) {
        const ts: number[][] = [];
        let length = 0;
        for (let n = 0; n < (bytes > 500000 ? 2 : 5); n++) {
          const a = now(),
            wire = records.map((x) => Buffer.from(c.encode(x))),
            b = now(),
            compressed = wire.map((x) => zip(x)),
            u = now(),
            plain = compressed.map((x) => unzip(x)),
            v = now(),
            copy = read(plain),
            w = now();
          assert.deepEqual(copy, records);
          length = compressed.reduce((s, x) => s + x.length, 0);
          ts.push([b - a, u - b, v - u, w - v, w - a]);
        }
        timings[name] = { length, ms: ts[0]!.map((_, i) => median(ts.map((t) => t[i]!))), samples: ts };
      }
      result.compression.push({ id, kind, bytes, timings, rss: process.memoryUsage().rss });
    }
  }
  const train = Array.from({ length: 500 }, (_, n) =>
    Object.fromEntries(
      Array.from({ length: 30 }, (_, k) => [
        "column" +
          ((k < 10 ? n * 11 + k : (n * 37 + k) % 5000) % 5000) +
          "_".repeat(1 + (((k < 10 ? n * 11 + k : (n * 37 + k) % 5000) % 5000) % 12)),
        k,
      ]),
    ),
  );
  const evaluation = Array.from({ length: 120 }, (_, i) =>
    Object.fromEntries(
      Array.from({ length: 20 }, (_, k) => [
        "column" + ((i * 101 + k * 5) % 5000) + "_".repeat(1 + (((i * 101 + k * 5) % 5000) % 12)),
        value(),
      ]),
    ),
  );
  const previous = await dictionary(["column4000_", "column7_"]);
  for (const policy of ["frequency", "savings", "alphabetical", "append"] as const)
    for (const limit of [16, 64, 128, 256, 512, 1000, 2048, 4096, 65536]) {
      const time = now();
      const r = await trainDictionary(train, {
        policy: policy === "append" ? "savings" : policy,
        limit,
        ...(policy === "append" ? { previous } : {}),
      });
      const elapsed = now() - time;
      const row = {
        policy,
        limit,
        size: r.dictionary.size,
        cost: Buffer.byteLength(JSON.stringify(r.dictionary.manifest())),
        elapsed,
        estimated: r.estimatedSavings,
        hits: evaluation.reduce(
          (s, x) => s + Object.keys(x).filter((k) => r.dictionary.id(k) !== undefined).length,
          0,
        ),
        bytes: {} as Record<string, number>,
      };
      for (const a of adapters) {
        const c = a.create({ dictionary: r.dictionary, external: r.dictionary.fingerprint });
        row.bytes[a.id] = evaluation.reduce((s, x) => {
          const b = c.encode(x);
          assert.deepEqual(c.decode(b), x);
          return s + b.length;
        }, 0);
      }
      result.training.push(row);
    }
  for (const n of [1, 10, 100, 1000, 10000, 100000]) {
    for (const id of ["JSON", "compact", "cbor.external", "msgpack.external", "bson.external"]) {
      const c = codecs[id]!,
        a = now();
      let bytes = 0,
        check = 0;
      for (let i = 0; i < n; i++) {
        const x = data[i % 100]!,
          b = c.encode(x);
        bytes += size(b);
        if ((c.decode(b) as Record<string, unknown>)[Object.keys(x)[0]!] === Object.values(x)[0]) check++;
      }
      assert.equal(check, n);
      result.scale.push({ n, id, bytes, ms: now() - a, rss: process.memoryUsage().rss });
    }
  }
}
result.maxRSS = process.resourceUsage().maxRSS;
const output = JSON.stringify(result);
if (process.env.OUT) fs.writeFileSync(process.env.OUT, output);
else console.log(output);
