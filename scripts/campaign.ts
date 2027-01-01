// FILE: scripts/campaign.ts
import { gzipSync, brotliCompressSync, constants } from "node:zlib";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import os from "node:os";
import type { Campaign, Row } from "../website/src/client/campaign.ts";
const started = new Date().toISOString();
const initialLoad = os.loadavg();
export function compressed(wire: string | Uint8Array) {
  return {
    gzip: gzipSync(wire).length,
    brotli: brotliCompressSync(wire, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } }).length,
  };
}
interface Trial {
  method: string;
  shape: string;
  iteration: number;
  main: number;
  external: number;
  downloaded: number;
  gzip: number;
  brotli: number;
  encode: number;
  decode: number;
  partialMs: number;
  elapsed: number;
  after: { rss: number };
}
function attachments(samples: number) {
  const lines = execFileSync(
    process.execPath,
    ["--expose-gc", "scripts/attachments.ts", "65536", "--website"],
    { encoding: "utf8", maxBuffer: 8000000 },
  );
  const trials = lines
    .trim()
    .split("\n")
    .map((line): Trial => JSON.parse(line))
    .filter((t) => t.iteration >= 0 && t.method !== "hash");
  const rows: Row[] = [];
  for (const a of Object.values(Object.groupBy(trials, (t) => t.method + "-" + t.shape))) {
    assert(a?.length === samples);
    const { method: lib, shape: name, main, external, downloaded, gzip, brotli } = a[0]!;
    const median = (fn: (t: Trial) => number) => a.map(fn).sort((a, b) => a - b)[Math.floor(samples / 2)]!;
    const times = a.map((t) => t.elapsed).sort((a, b) => a - b);
    const round = times[Math.floor(samples / 2)]!;
    rows.push({
      category: "E",
      name,
      lib,
      status: ["native", "reference", "lazy", "partial"].includes(lib)
        ? "EQUIVALENT UNDER DOCUMENTED PROFILE"
        : "FULLY EQUIVALENT",
      main,
      external,
      downloaded,
      bytes: main + external,
      gzip: gzip + external,
      brotli: brotli + external,
      encode: median((t) => t.encode),
      decode: median((t) => t.decode + t.partialMs),
      round,
      p95: times[Math.ceil(samples * 0.95) - 1]!,
      ops: 1000 / round,
      rss: Math.max(...a.map((t) => t.after.rss)),
    });
  }
  for (const name of ["single", "equal"])
    for (const lib of ["seroval", "superjson", "devalue"])
      rows.push({ category: "E", name, lib, status: "NOT TESTED" });
  return rows;
}
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
const version = (name: string): string =>
  JSON.parse(readFileSync("node_modules/" + name + "/package.json", "utf8")).version;
export function publishResults(
  input: (Row & { raw?: number[][]; stats?: { median: number; ops: number; p95: number }[] })[],
  samples: number,
) {
  const results: Row[] = input.map(({ category, name, lib, status, stats, raw, bytes, gzip, brotli }) => {
    const row = { category, name, lib, status };
    if (!stats || !raw) return row;
    assert(bytes && gzip && brotli && raw.length === samples);
    return {
      ...row,
      bytes,
      gzip,
      brotli,
      encode: stats[0]!.median,
      decode: stats[1]!.median,
      round: stats[2]!.median,
      p95: stats[2]!.p95,
      ops: stats[2]!.ops,
      rss: Math.max(...raw.map((t) => t[4]!)),
    };
  });
  results.push(...attachments(samples));
  const versions: Record<string, string> = { V8: process.versions.v8 };
  for (const lib of ["seroval", "superjson", "devalue", "flatted", "cborg", "msgpackr"])
    versions[lib] = version(lib);
  versions.mongodb = version("bson");
  for (const [id, suffix] of Object.entries({
    JSONY: "",
    CBOR: "-cbor",
    BSON: "-bson",
    MessagePack: "-msgpack",
  }))
    versions[id] = version("@kibibox/jsony" + suffix);
  const source = createHash("sha256");
  for (const file of [
    ...git("ls-files", "packages/*/src/*.ts").split("\n"),
    "scripts/attachments.ts",
    "scripts/equivalence.ts",
    "scripts/campaign.ts",
    "scripts/references.ts",
  ])
    source.update(file).update(readFileSync(file));
  const data: Campaign = {
    schema: 1,
    started,
    load: { before: initialLoad, after: os.loadavg(), logicalCPUs: os.cpus().length },
    date: new Date().toISOString(),
    node: process.version,
    os: os.type() + " " + os.release(),
    cpu: os.cpus()[0]!.model,
    arch: os.arch(),
    samples,
    seed: 71,
    lock: createHash("sha256").update(readFileSync("package-lock.json")).digest("hex"),
    commit: git("rev-parse", "HEAD"),
    dirty: !!git("status", "--porcelain"),
    source: source.digest("hex"),
    versions,
    results,
  };
  writeFileSync("website/src/content/benchmarks.json", JSON.stringify(data, null, 2) + "\n");
  console.log(
    versions,
    Object.entries(Object.groupBy(results, (r) => r.status)).map(([status, rows]) => [status, rows?.length]),
  );
}
