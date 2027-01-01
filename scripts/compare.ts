// FILE: scripts/compare.ts
import fs from "node:fs";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual as equal } from "node:util";
import { gzipSync, brotliCompressSync } from "node:zlib";
const [mode = "quick", lib] = process.argv.slice(2),
  dir = (process.env.RESULTS ?? ".dev-artifacts/packages/") + (mode === "report" ? "full" : mode);
const libs = [
  "JSON",
  "JSONY",
  "annotated",
  "CBOR",
  "MessagePack",
  "BSON",
  "msgpackr",
  "mongodb",
  "v8",
  "cborg",
  ...(process.env.RC1 ? ["RC1"] : []),
  "superjson",
  "devalue",
  "flatted",
  "@ungap/structured-clone",
  "structuredClone",
];
const manifest = JSON.parse(fs.readFileSync("package.json", "utf8"));
const current: string = JSON.parse(fs.readFileSync("packages/core/package.json", "utf8")).version;
const version = (l: string) =>
  (
    ({
      RC1: "1.0.0-rc.1",
      annotated: current,
      CBOR: current,
      MessagePack: current,
      BSON: current,
      msgpackr: "2.1.5",
      mongodb: "8.0.0",
      cborg: "7.0.1",
    }) as Record<string, string>
  )[l] ??
  manifest.devDependencies[l] ??
  (l === "JSONY"
    ? JSON.parse(fs.readFileSync("packages/core/package.json", "utf8")).version
    : process.version);
if (!lib) {
  fs.mkdirSync(dir, { recursive: true });
  if (mode !== "report")
    for (const name of libs)
      for (let i = 0; i < (mode === "quick" ? 1 : 3); i++) {
        const data = execFileSync(process.execPath, ["--expose-gc", import.meta.filename, mode, name], {
          maxBuffer: 8e6,
        });
        fs.writeFileSync(dir + "/" + name.split("/").pop() + i + ".json", data);
      }
  const runs = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(fs.readFileSync(dir + "/" + f, "utf8")));
  let table =
    "| Dataset | Codec | Result | Median round trip ms | Bytes | Gzip | Brotli |\n|---|---|---|---:|---:|---:|---:|\n";
  for (const key of Object.keys(runs[0].rows))
    for (const name of libs) {
      const group = runs.filter((r) => r.lib === name).map((r) => r.rows[key]);
      const r = group[0],
        med = group.map((x) => x.round?.median).sort((a, b) => a - b)[Math.floor(group.length / 2)];
      table +=
        "| " +
        [key, name, r.status, med?.toFixed(4) ?? "—", r.bytes ?? "—", r.gzip ?? "—", r.brotli ?? "—"].join(
          " | ",
        ) +
        " |\n";
    }
  fs.writeFileSync(dir + "/report.md", table);
  console.log(dir + "/report.md");
  process.exit();
}
const start = performance.now();
async function extra(name: string) {
  if (name === "v8" || name === "mongodb") {
    const b = await import(name === "v8" ? "node:v8" : "bson");
    return { stringify: b.serialize, parse: b.deserialize };
  }
  if (name === "msgpackr") {
    const { Packr } = await import("msgpackr");
    const c = new Packr({ useRecords: false, variableMapSize: true });
    return { stringify: (x: unknown) => c.pack(x), parse: (b: Uint8Array) => c.unpack(b) };
  }
  const b = (
    name === "BSON"
      ? (await import("@kibibox/jsony-bson")).BSON
      : (await import("@kibibox/jsony-msgpack")).MessagePack
  ).create({
    views: "full",
  });
  return { stringify: b.encode, parse: b.decode };
}
const codec = ["MessagePack", "BSON", "msgpackr", "mongodb", "v8"].includes(lib)
  ? await extra(lib)
  : lib === "JSON"
    ? JSON
    : lib === "structuredClone"
      ? null
      : lib === "JSONY"
        ? (await import("@kibibox/jsony")).JSONY.create({ views: "full" })
        : lib === "annotated"
          ? (await import("@kibibox/jsony/native")).JSONY
          : lib === "RC1"
            ? (await import(process.env.RC1!)).JSONY
            : lib === "CBOR" || lib === "cborg"
              ? await (async () => {
                  const b =
                    lib === "CBOR"
                      ? (await import("@kibibox/jsony-cbor")).CBOR.create({ views: "full" })
                      : await import("cborg");
                  return { stringify: b.encode, parse: b.decode };
                })()
              : lib === "superjson"
                ? (await import("superjson")).default
                : await import(lib === "@ungap/structured-clone" ? lib + "/json" : lib);
const init = performance.now() - start;
const row = (i: number) => ({ id: i, title: "Item " + i, active: i % 2 === 0 }),
  list = (n: number) => Array.from({ length: n }, (_, i) => row(i));
const shared = row(2),
  cycle: { self?: unknown } = {};
cycle.self = cycle;
const array: unknown[] = [];
array.push(array);
const map = new Map();
map.set("self", map);
const set = new Set();
set.add(set);
const buf = new ArrayBuffer(16);
new Uint8Array(buf)[4] = 37;
const fixtures = {
  primitive: 42,
  small: row(1),
  flat: Object.fromEntries(list(20).map((x) => ["p" + x.id, x.id])),
  rows100: list(100),
  rows1000: list(1000),
  rows10000: list(10000),
  business: { order: { items: list(12), address: { city: "Paris" } } },
  deep: list(48).reduce<unknown>((v) => ({ v }), 1),
  shared: { x: shared, y: shared },
  cycle,
  dates: new Map([["time", new Date(42)]]),
  collections: new Set([new Map([[1, row(1)]])]),
  numbers: [-0, Infinity, -Infinity, NaN],
  binary: new Uint8Array([1, 255]),
  backing: [new Uint8Array(buf, 4, 3), new DataView(buf, 2, 7)],
  text: "λ".repeat(65536),
  repeated: list(100).map(() => ({ name: "same" })),
  response: { items: list(50), next: "p2" },
  state: { selected: shared, items: [shared], when: new Date(0) },
  mixed: { cycle, map, set, shared: [shared, shared], time: new Date(0) },
  undefined,
  bigint: 23n,
  bigints: [1n, -(2n ** 100n)],
  optional: { value: undefined },
  largeBytes: new Uint8Array(8192),
  manyRefs: Array(1000).fill(shared),
  nan: NaN,
  infinity: Infinity,
  negativeInfinity: -Infinity,
  negativeZero: -0,
  date: new Date(42),
  invalidDate: new Date(NaN),
  regexp: /a/gi,
  url: new URL("https://example.org/"),
  params: new URLSearchParams("a=1&a=2"),
  error: new Error("sample"),
  aggregate: new AggregateError([1], "group"),
  buffer: buf,
  view: new DataView(buf),
  recursiveArray: array,
  recursiveMap: map,
  recursiveSet: set,
  custom: new (class Example {
    x = 1;
  })(),
};
function faithful(k: string, a: unknown, value: unknown) {
  const b = value;
  if (!equal(a, b) || (a === b && a !== null && typeof a === "object")) return false;
  if (k === "manyRefs") return Array.isArray(b) && b.every((x: unknown) => x === b[0]);
  if (k === "shared") return (b as typeof fixtures.shared).x === (b as typeof fixtures.shared).y;
  if (k === "cycle") return (b as typeof cycle).self === b;
  if (k === "state") {
    const state = b as typeof fixtures.state;
    return state.items[0] === state.selected;
  }
  if (k === "backing") {
    const b = value as [Uint8Array, DataView];
    return (
      b[0].buffer === b[1].buffer && b[0].byteOffset === 4 && b[1].byteOffset === 2 && equal(b[0].buffer, buf)
    );
  }
  if (k === "mixed") {
    const b = value as typeof fixtures.mixed;
    return (
      b.shared[0] === b.shared[1] &&
      b.cycle.self === b.cycle &&
      b.map.get("self") === b.map &&
      b.set.has(b.set)
    );
  }
  if (k === "aggregate") return equal((b as AggregateError).errors, [1]);
  if (k === "params" || k === "url")
    return (b as object).constructor === (a as object).constructor && String(b) === String(a);
  if (k === "recursiveArray") return Array.isArray(b) && b[0] === b;
  if (k === "recursiveMap") return b instanceof Map && b.get("self") === b;
  if (k === "recursiveSet") return b instanceof Set && b.has(b);
  return true;
}
let sink;
function measure(fn: () => unknown) {
  for (let i = 0; i < 2; i++) sink = fn();
  const samples = [];
  for (let i = 0; i < (mode === "quick" ? 3 : 11); i++) {
    const t = performance.now();
    sink = fn();
    samples.push(performance.now() - t);
  }
  const ms = samples.reduce((a, b) => a + b);
  samples.sort((a, b) => a - b);
  return {
    median: samples[Math.floor(samples.length / 2)],
    p95: samples[Math.ceil(samples.length * 0.95) - 1],
    ops: (samples.length * 1000) / ms,
    ms,
    samples,
  };
}
type Timing = ReturnType<typeof measure>;
type Measurement = {
  status?: string;
  error?: string;
  round?: Timing;
  write?: Timing;
  read?: Timing;
  encode?: Timing;
  decode?: Timing;
  first?: number;
  bytes?: number;
  gzip?: number;
  brotli?: number;
  heapAfterRounds?: number;
  heapBefore?: number;
  heapDelta?: number;
  MBps?: number;
};
const rows: Record<string, Measurement> = {};
for (const [key, v] of Object.entries(fixtures)) {
  if (mode === "quick" && key === "rows10000") continue;
  const r: Measurement = (rows[key] = {});
  const round = () => (codec ? codec.parse(codec.stringify(v)) : structuredClone(v));
  try {
    const t = performance.now(),
      b = round();
    r.first = performance.now() - t;
    if (!faithful(key, v, b)) {
      r.status = "lossy";
      continue;
    }
    r.status = "equivalent";
    if (codec) {
      const text = codec.stringify(v);
      if (typeof text !== "string" && !(text instanceof Uint8Array)) {
        r.status = "unsupported";
        continue;
      }
      r.bytes = Buffer.byteLength(text);
      r.gzip = gzipSync(text).length;
      r.brotli = brotliCompressSync(text).length;
      r.write = measure(() => codec.stringify(v));
      r.read = measure(() => codec.parse(text));
      if (lib === "JSONY") {
        const d = codec.encode(v);
        r.encode = measure(() => codec.encode(v));
        r.decode = measure(() => codec.decode(d));
      }
    }
    sink = null;
    global.gc!();
    const before = process.memoryUsage().heapUsed;
    r.round = measure(round);
    r.heapAfterRounds = process.memoryUsage().heapUsed;
    r.heapBefore = before;
    sink = null;
    global.gc!();
    r.heapDelta = process.memoryUsage().heapUsed - before;
    if (r.bytes) r.MBps = (r.bytes * r.round.ops) / 1e6;
  } catch (e) {
    r.status = "failed";
    r.error = e instanceof Error ? e.name : String(e);
  }
}
console.log(
  JSON.stringify({
    lib,
    version: version(lib),
    init,
    cpu: os.cpus()[0]!.model,
    os: os.platform() + os.release(),
    arch: os.arch(),
    runtime: process.version,
    peakKiB: process.resourceUsage().maxRSS,
    rows,
  }),
);
