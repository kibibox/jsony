// FILE: scripts/storage.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { inspect } from "node:util";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { storage, StorageError } from "@kibibox/jsony/storage";
import { JSONY, defaultJSONYPlugins } from "@kibibox/jsony";
import { dictionary } from "@kibibox/jsony/dictionary";
import { CBOR } from "@kibibox/jsony-cbor";
import { MessagePack } from "@kibibox/jsony-msgpack";
import { BSON } from "@kibibox/jsony-bson";
import { memory, filesystem, s3 } from "../examples/providers.ts";
import { knownDate, graph, tagged, schema, check } from "./references.ts";
import type { BinaryHandle, BinaryReference, StorageOptions } from "@kibibox/jsony/storage";
type Links<T> = { a: T; b: T; alias: T; self: unknown };
const code = (code: string) => ({ code });
for (const size of [0, 1, 8191, 8192, 8193, 16384, 65536, 1048576, 10485760]) {
  test("threshold " + size, async () => {
    const provider = memory(),
      s = storage({ provider });
    const x = new Uint8Array(size).fill(17);
    const text = await s.stringifyAsync(x);
    assert.equal(provider.puts, Number(size > 8192));
    assert.deepEqual(await s.parseAsync(text), x);
    assert.equal(provider.hits, provider.puts);
  });
}
test("sync policy and no authority from application fields", async () => {
  const provider = memory(),
    s = storage({ provider, policy: "external" }),
    x = new Uint8Array([4]);
  assert.throws(() => s.stringify(x), code("ASYNC_REQUIRED"));
  assert.equal(provider.puts, 0);
  const t = await s.stringifyAsync(x);
  assert.throws(() => s.parse(t), code("ASYNC_REQUIRED"));
  assert.equal((s.parse(t, "reference") as BinaryReference).id, "1");
  await assert.rejects(storage().parseAsync(t), code("PROVIDER_REQUIRED"));
  await assert.rejects(storage({ policy: "external" }).stringifyAsync(x), code("PROVIDER_REQUIRED"));
  assert.deepEqual(storage().parse(storage().stringify(x)), x);
  assert.deepEqual(s.parse(await storage({ provider, policy: "embed" }).stringifyAsync(x)), x);
  assert.equal(provider.puts, 1);
  const fake = JSON.parse(t).$m;
  assert.deepEqual(await s.parseAsync(await s.stringifyAsync(fake)), fake);
  assert.throws(() => s.stringify({ $m: fake }));
  assert.throws(() => JSONY.parse(t));
  assert.equal(provider.hits, 0);
  assert.throws(() => storage({ concurrency: 0 }), code("INVALID_OPTIONS"));
});
test("deduplication and explicit lazy retry", async () => {
  const provider = memory(true),
    s = storage({ provider, threshold: 0 });
  const a = new Uint8Array([1, 2]),
    b = a.slice();
  const x = { a, b, alias: a };
  Object.assign(x, { self: x });
  const t = await s.stringifyAsync(x);
  assert.equal(provider.objects.size, 1);
  assert.equal(provider.puts, 2);
  const refs = (await s.parseAsync(t, "reference")) as Links<BinaryReference>;
  assert.equal(refs.a.id, refs.b.id);
  assert.equal(refs.alias, refs.a);
  assert.equal(refs.self, refs);
  assert.equal(refs.a.kind, "Uint8Array");
  const lazy = (await s.parseAsync(t, "lazy")) as Links<BinaryHandle>;
  inspect(lazy);
  JSON.stringify(lazy.a);
  Object.entries(lazy.b);
  assert.equal(provider.hits, 0);
  const id = refs.a.id;
  provider.objects.delete(id);
  await assert.rejects(lazy.a.load(), code("MISSING"));
  provider.objects.set(id, b);
  const [u, v, w] = await Promise.all([lazy.a.load(), lazy.alias.load(), lazy.b.load()]);
  assert.equal(u, v);
  assert.notEqual(u, w);
  assert.equal(provider.hits, 2);
  assert.equal(await lazy.a.load(), u);
  const y = (await s.parseAsync(t)) as Links<Uint8Array>;
  assert.equal(provider.hits, 3);
  assert.equal(y.a, y.alias);
  assert.notEqual(y.a, y.b);
  y.a[0] = 9;
  assert.equal(y.b[0], 1);
  assert.equal(b[0], 1);
  provider.objects.set(id, new Uint8Array([0, 0]));
  await assert.rejects(s.parseAsync(t), code("INTEGRITY"));
});
test("partial and pooled views expose only visible bytes", async () => {
  const provider = memory(),
    s = storage({ provider, policy: "external" });
  const b = new ArrayBuffer(4096);
  new Uint8Array(b).fill(21);
  const input = [
    new DataView(b, 3, 4),
    new Uint32Array(b, 8, 3),
    new Float64Array(b, 8, 2),
    new Int8Array(b, 5, 0),
    Buffer.from([1, 2, 3, 4]).subarray(1, 3),
    new BigInt64Array(b, 0, 2),
    new ArrayBuffer(17),
  ];
  const t = await s.stringifyAsync(input);
  const out = await s.parseAsync(t);
  assert(Array.isArray(out));
  for (const [i, x] of input.entries()) {
    const expected = new Uint8Array(
      x instanceof ArrayBuffer ? x : x.buffer,
      x instanceof ArrayBuffer ? 0 : x.byteOffset,
      x.byteLength,
    );
    assert.equal(out[i].constructor, x.constructor);
    assert.deepEqual(provider.objects.get(String(i + 1)), expected);
    assert.deepEqual(new Uint8Array(out[i].buffer ?? out[i]), expected);
  }
  const other = storage({ provider, threshold: 8 });
  await other.stringifyAsync(new Uint32Array(3));
  assert.equal(provider.puts, input.length + 1);
});
for (const concurrency of [1, 2, 4, 8, 16])
  test("bounded operations " + concurrency, async () => {
    let peak = 0,
      n = 0;
    const pause = async () => {
      peak = Math.max(peak, ++n);
      await new Promise((r) => setImmediate(r));
      n--;
    };
    const s = storage({
      provider: {
        async put(b) {
          await pause();
          return String(b[0]);
        },
        async get(id) {
          await pause();
          return Uint8Array.of(+id);
        },
      },
      concurrency,
      threshold: 0,
    });
    const input = Array.from({ length: 32 }, (_, i) => Uint8Array.of(i));
    const text = await s.stringifyAsync(input);
    assert.equal(peak, concurrency);
    peak = 0;
    assert.deepEqual(await s.parseAsync(text), input);
    assert.equal(peak, concurrency);
  });
test("limits, cancellation, partial writes and redaction", async () => {
  const p = memory(),
    a = Uint8Array.of(1, 2),
    b = a.slice();
  const t = await storage({ provider: p, threshold: 0 }).stringifyAsync([a, b]);
  for (const caps of [{ maxObjects: 1 }, { maxBytes: 3 }]) {
    const s = storage({ provider: p, threshold: 0, ...caps });
    await assert.rejects(s.parseAsync(t), code("LIMIT"));
    await assert.rejects(s.stringifyAsync([a, b]), code("LIMIT"));
  }
  assert.equal(p.puts, 2);
  assert.equal(p.hits, 0);
  const ctrl = new AbortController();
  const opts: StorageOptions = {
    provider: {
      async put() {
        ctrl.abort();
        return "a";
      },
      async get() {
        throw Error("secret");
      },
    },
    signal: ctrl.signal,
    policy: "external",
    concurrency: 1,
  };
  await assert.rejects(
    storage(opts).stringifyAsync([a, b]),
    (e) => e instanceof StorageError && e.code === "ABORTED" && e.written.length === 1,
  );
  await assert.rejects(storage(opts).parseAsync(t), code("ABORTED"));
  let i = 0;
  const s = storage({
    provider: {
      ...opts.provider!,
      async put() {
        if (i++) throw Error("secret");
        return "ok";
      },
    },
    concurrency: 1,
    threshold: 0,
  });
  await assert.rejects(
    s.stringifyAsync([a, b]),
    (e) =>
      e instanceof StorageError &&
      e.code === "UPLOAD" &&
      e.written[0] === "ok" &&
      !String(e).includes("secret"),
  );
  await assert.rejects(s.parseAsync(t), code("DOWNLOAD"));
  for (const field of [{ kind: "Object" }, { id: "" }, { byteLength: -1 }, { kind: "Uint32Array" }]) {
    const doc = JSON.parse(t);
    Object.assign(doc[1].$m.binary, field);
    await assert.rejects(storage({ provider: p }).parseAsync(JSON.stringify(doc)), code("INVALID_REFERENCE"));
  }
  assert.equal(p.hits, 0);
  p.objects.set("1", a.slice(1));
  await assert.rejects(storage({ provider: p }).parseAsync(t), code("LENGTH"));
});
const d = await dictionary(["a", "b", "kind", "binary", "id", "byteLength", "plugin"]);
for (const c of [CBOR, MessagePack, BSON])
  test(c.id + " dictionary, graph and notation", async () => {
    const s = storage({ provider: memory(), threshold: 0 });
    const x = { a: Uint8Array.of(4), $m: "app", id: 2n };
    Object.assign(x, { b: x.a });
    Object.assign(x, { self: x });
    for (const codec of [
      c.create({ prefix: "@", dictionary: d }),
      c.create({ prefix: "@", dictionary: d, external: d.fingerprint }),
    ]) {
      const b = await s.encodeAsync(x, codec);
      check(x, await s.decodeAsync(b, codec));
      const y = (await s.decodeAsync(b, codec, "lazy")) as { a: BinaryHandle };
      assert.deepEqual(await y.a.load(), x.a);
    }
  });
test("annotated and custom plugin", async () => {
  class Box {
    a: Uint8Array;
    constructor(a: Uint8Array) {
      this.a = a;
    }
  }
  const plugin: import("@kibibox/jsony").JSONYPlugin = {
    name: "Box",
    semantic: "example:box",
    accepts: (x) => x instanceof Box,
    toJSONY: (v, c) => ({ $m: { type: "object", plugin: "example:box" }, value: c!.encode((v as Box).a) }),
    create: (n, c) => new Box((c.decode(Reflect.get(n, "value")) as Uint8Array).slice()),
  };
  const s = storage({
    provider: memory(),
    policy: "external",
    compact: { plugins: [...defaultJSONYPlugins, plugin] },
  });
  const x = new Box(Uint8Array.of(4));
  assert.deepEqual(await s.decodeDocumentAsync(await s.encodeDocumentAsync(x)), x);
});
test("filesystem restart, corruption, missing and traversal", async () => {
  const dir = await mkdtemp(tmpdir() + "/jsony-");
  try {
    const a = await filesystem(dir),
      b = Uint8Array.of(5);
    const id = await a.put(b);
    const p = await filesystem(dir);
    assert.equal(await p.put(b), id);
    assert.deepEqual(new Uint8Array(await p.get(id)), b);
    await assert.rejects(p.get("../data"), code("INVALID_REFERENCE"));
    await assert.rejects(p.get("a".repeat(64)), code("MISSING"));
    await writeFile(dir + "/" + id, "bad");
    await assert.rejects(p.get(id), code("INTEGRITY"));
  } finally {
    await rm(dir, { force: true, recursive: true });
  }
});
test("mocked S3 commands", async () => {
  class Command {
    input: import("../examples/providers.ts").ObjectInput;
    constructor(input: Command["input"]) {
      this.input = input;
    }
  }
  let stored: Command["input"] | undefined;
  const provider = s3<Command>(
    {
      async send({ input }, { abortSignal }) {
        assert(abortSignal);
        assert.match(input.Key, /^tenant\/[a-f0-9]{64}$/);
        if (input.Body) stored = input;
        else if (input.Key !== stored?.Key) throw Object.assign(Error(), { name: "NoSuchKey" });
        else return { Body: { transformToByteArray: async () => stored!.Body! } };
      },
    },
    { GetObjectCommand: Command, PutObjectCommand: Command },
    "test",
    "tenant",
  );
  const { signal } = new AbortController();
  const id = await provider.put(Uint8Array.of(1), signal);
  assert.deepEqual(await provider.get(id, signal), Uint8Array.of(1));
  await assert.rejects(provider.get("b".repeat(64), signal), code("MISSING"));
});
test("independent benchmark oracles reject value and topology mutations", () => {
  const a: { a?: unknown } = {};
  a.a = a;
  for (const [[enc, dec], x] of [
    [knownDate, { when: new Date(42), s: new Date().toISOString() }],
    [schema, [{ id: 1, title: "a", active: true, when: new Date(1), big: 4n }]],
    [graph, a],
    [
      tagged(["date", "big", "void", "num", "bytes", "map"]),
      [1n, new Date(1), undefined, -0, NaN, Infinity, -Infinity, new Map([[1, new Set()]]), Uint8Array.of(4)],
    ],
  ] as const)
    check(x, dec(enc(x)));
  for (const [x, y] of [
    [Object.assign(/test/g, { lastIndex: 2 }), /test/g],
    [/test/i, /test/g],
    [Array(2), Array(3)],
    [new Date(0), 0],
    [1n, 1],
    [{ a: undefined }, {}],
    [-0, 0],
    [
      [a, a],
      [a, {}],
    ],
    [Uint8Array.of(1), Uint8Array.of(2)],
    [
      [{}, {}],
      [a, a],
    ],
  ])
    assert.throws(() => check(x, y));
  assert.throws(() => tagged([])[0]({ $t: "date" }));
});
test("full views share one backing, isolated slices do not", async () => {
  const provider = memory(),
    s = storage({ provider, policy: "external" });
  const b = new ArrayBuffer(12);
  const t = await s.stringifyAsync([b, new DataView(b), new Uint32Array(b), new Uint8Array(b, 1)]);
  const y = (await s.parseAsync(t)) as [ArrayBuffer, DataView, Uint32Array, Uint8Array];
  assert.equal(y[1].buffer, y[0]);
  assert.equal(y[2].buffer, y[0]);
  assert.notEqual(y[3].buffer, y[0]);
  const handles = (await s.parseAsync(t, "lazy")) as [BinaryHandle, BinaryHandle];
  assert.equal(((await handles[1].load()) as DataView).buffer, await handles[0].load());
  assert.equal(provider.puts, 2);
  assert.equal(provider.hits, 3);
});
