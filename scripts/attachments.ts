// FILE: scripts/attachments.ts
import { JSONY } from "@kibibox/jsony";
import { CBOR } from "@kibibox/jsony-cbor";
import { MessagePack } from "@kibibox/jsony-msgpack";
import { BSON } from "@kibibox/jsony-bson";
import { storage } from "@kibibox/jsony/storage";
import { memory, digest, filesystem } from "../examples/providers.ts";
import { check } from "./references.ts";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { compressed } from "./campaign.ts";
const website = process.argv[3] === "--website";
const sizes = [8192, 65536, 1048576, 10485760, 104857600];
if (!process.argv[2]) {
  for (const size of sizes)
    execFileSync(process.execPath, ["--expose-gc", import.meta.filename, String(size)], { stdio: "inherit" });
  process.exit();
}
const size = Number(process.argv[2]);
const now = () => performance.now();
const mem = () => ({ ...process.memoryUsage(), peakKiB: process.resourceUsage().maxRSS });
// Known schema. Deduplicate repeated JS objects using local indices, not content IDs.
type Payload = { files: Uint8Array[] };
function native(p: import("@kibibox/jsony/storage").BinaryProvider, concurrency: number) {
  return {
    async encode({ files }: Payload) {
      const unique = [...new Set(files)],
        ids = new Map(unique.map((v, i) => [v, i])),
        refs = [];
      for (let i = 0; i < unique.length; i += concurrency)
        refs.push(
          ...(await Promise.all(
            unique.slice(i, i + concurrency).map(async (b) => [await p.put(b.slice()), b.byteLength]),
          )),
        );
      return JSON.stringify({ refs, order: files.map((b) => ids.get(b)) });
    },
    async decode(text: string) {
      const { refs, order }: { refs: [string, number][]; order: number[] } = JSON.parse(text),
        values: Uint8Array[] = [];
      for (let i = 0; i < refs.length; i += concurrency)
        values.push(
          ...(await Promise.all(
            refs.slice(i, i + concurrency).map(async ([id, length]) => {
              const b = await p.get(id);
              if (b.byteLength !== length) throw Error("length");
              return new Uint8Array(b);
            }),
          )),
        );
      return { files: order.map((i) => values[i]) };
    },
  };
}
const methods = [
  "native",
  "external",
  "sha",
  "reference",
  "lazy",
  "partial",
  "base64",
  "JSONY",
  "CBOR",
  "MessagePack",
  "BSON",
];
async function trial(method: string, x: Payload, shape: string, concurrency: number, iteration: number) {
  const dir = method === "disk" ? await mkdtemp(tmpdir() + "/jsony-bench-") : undefined;
  try {
    const backend = dir ? await filesystem(dir) : memory(method === "sha");
    const counters = { uploads: 0, downloads: 0, uploaded: 0, downloaded: 0, putMs: 0, getMs: 0 };
    const p = {
      async put(b: Uint8Array) {
        const t = now(),
          id = await backend.put(b);
        counters.uploads++;
        counters.uploaded += b.length;
        counters.putMs += now() - t;
        return id;
      },
      async get(id: string) {
        const t = now(),
          b = await backend.get(id);
        counters.downloads++;
        counters.downloaded += b.length;
        counters.getMs += now() - t;
        return b;
      },
    };
    const s = storage({ provider: p, policy: shape === "mixed" ? "threshold" : "external", concurrency });
    const codecs = { JSONY, CBOR, MessagePack, BSON };
    const codec = codecs[method as keyof typeof codecs];
    const target: {
      encode(x: Payload): string | Uint8Array | Promise<string>;
      decode(t: string | Uint8Array): unknown;
    } =
      method === "native"
        ? native(p, concurrency)
        : method === "base64"
          ? {
              encode: (x: Payload) =>
                JSON.stringify(
                  x.files.map((b) => Buffer.from(b.buffer, b.byteOffset, b.byteLength).toString("base64")),
                ),
              decode: (t: string) => ({
                files: JSON.parse(t).map((b: string) => new Uint8Array(Buffer.from(b, "base64"))),
              }),
            }
          : codec
            ? !("id" in codec)
              ? { encode: codec.stringify, decode: codec.parse }
              : codec
            : {
                encode: s.stringifyAsync,
                decode: (t: string) =>
                  s.parseAsync(
                    t,
                    method === "reference"
                      ? "reference"
                      : ["lazy", "partial"].includes(method)
                        ? "lazy"
                        : "eager",
                  ),
              };
    global.gc!();
    const before = mem(),
      t = now(),
      wire = await target.encode(x),
      encode = now() - t,
      mid = website ? before : mem();
    const start = now(),
      y = (await target.decode(wire)) as {
        files: (Uint8Array | import("@kibibox/jsony/storage").BinaryReference)[];
      },
      decode = now() - start;
    let elapsed = now() - t;
    let partialMs = 0;
    if (method === "partial") {
      const time = now(),
        b = await (y.files.at(-1) as import("@kibibox/jsony/storage").BinaryHandle).load();
      elapsed = now() - t;
      partialMs = now() - time;
      check(x.files.at(-1), b);
    }
    const after = mem();
    if (["reference", "lazy", "partial"].includes(method)) {
      assert.equal(y.files.length, x.files.length);
      for (const [i, b] of y.files.entries()) {
        assert.equal(b.byteLength, x.files[i]!.byteLength);
        if (!ArrayBuffer.isView(b)) {
          assert.equal(b.kind, "Uint8Array");
          assert.equal(typeof b.id, "string");
          if (website && "objects" in backend && backend.objects instanceof Map) {
            check(x.files[i], backend.objects.get(b.id));
            assert.equal("load" in b, method !== "reference");
          }
        }
      }
      assert.equal(counters.downloads, Number(method === "partial"));
    } else check(x, y);
    const main = typeof wire === "string" ? Buffer.byteLength(wire) : wire.byteLength;
    const external = !("objects" in backend && backend.objects instanceof Map)
      ? counters.uploaded
      : [...backend.objects.values()].reduce((sum, b) => sum + b.length, 0);
    global.gc!();
    console.log(
      JSON.stringify({
        ...(website ? { ...compressed(wire), elapsed } : {}),
        method,
        size,
        shape,
        count: x.files.length,
        iteration,
        concurrency,
        main,
        external,
        stored: main + external,
        transfer: main + counters.uploaded + counters.downloaded,
        encode,
        decode,
        partialMs,
        ...counters,
        before,
        mid,
        after,
        retained: mem(),
      }),
    );
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true });
  }
}
const bytes = Uint8Array.from({ length: Math.min(size, 65536) }, (_, i) => (i * 37 + 11) % 256);
const b = new Uint8Array(size);
for (let i = 0; i < size; i += bytes.length) b.set(bytes, i);
const scenarios: [string, Uint8Array[]][] = [["single", [b]]];
if (website) scenarios.push(["equal", [b, b.slice(), b.slice()]]);
else if (size === 8192 || size === 65536)
  for (const n of [10, 100])
    for (const shape of ["alias", "equal", "distinct"])
      scenarios.push([
        shape,
        Array.from({ length: n }, (_, i) => {
          if (shape === "alias") return b;
          const a = b.slice();
          if (shape === "distinct") a[0] = i;
          return a;
        }),
      ]);
if (!website && size === 65536) scenarios.push(["mixed", [Uint8Array.of(1), b]]);
for (const [shape, files] of scenarios) {
  const selected = website
    ? ["JSONY", "native", "external", "reference", "lazy", "partial", "sha"]
    : methods.filter(
        (k) =>
          ["external", "sha", "lazy", "reference", "partial"].includes(k) ||
          (shape !== "mixed" && k === "native") ||
          (shape === "single" && size <= 10485760 && (k === "base64" || size <= 1048576)),
      );
  if (!website && shape === "single" && size <= 10485760) selected.push("disk");
  const x = { files };
  for (let i = website ? -2 : -1; i < (website ? 21 : 3); i++) {
    const t = now();
    digest(b);
    console.log(JSON.stringify({ method: "hash", ms: now() - t, size, shape, iteration: i }));
    for (let j = 0; j < selected.length; j++)
      await trial(selected[(j + i + selected.length) % selected.length]!, x, shape, 4, i);
  }
  if (shape === "distinct" && files.length === 100)
    for (const n of [1, 2, 8, 16]) for (let i = 0; i < 3; i++) await trial("external", x, shape, n, i);
}
