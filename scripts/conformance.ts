// FILE: scripts/conformance.ts
import assert from "node:assert/strict";
import { JSONY, defaultJSONYPlugins, withJSONYMeta } from "@kibibox/jsony";
import { dictionary, dictionaries, importDictionary } from "@kibibox/jsony/dictionary";
import { CBOR } from "@kibibox/jsony-cbor";
import { MessagePack } from "@kibibox/jsony-msgpack";
import { BSON } from "@kibibox/jsony-bson";
import test from "node:test";
const adapters = [CBOR, MessagePack, BSON];
const d = await dictionary([
  "name",
  "items",
  "01",
  "a",
  "λ",
  "1",
  "__proto__",
  "constructor",
  "prototype",
  "",
  "$m",
  "@m",
  "$v",
  "type",
  "bytes",
  "_bsontype",
  "~z",
]);
const next = await d.successor(["other"]);
const restored = await importDictionary(JSON.parse(JSON.stringify(d.manifest())));
const rich = [
  new Date(1),
  /a/gi,
  new Map<number | string, string>([
    [1, "n"],
    ["1", "s"],
  ]),
  new Set(["a"]),
  new URL("https://example.com"),
  new URLSearchParams("q=1"),
  new ArrayBuffer(4),
  new SharedArrayBuffer(4),
  new DataView(new ArrayBuffer(4)),
  ...[
    Int8Array,
    Uint8Array,
    Uint8ClampedArray,
    Int16Array,
    Uint16Array,
    Int32Array,
    Uint32Array,
    Float32Array,
    Float64Array,
    BigInt64Array,
    BigUint64Array,
  ].map((T) => new T(2)),
  ...[Error, RangeError, TypeError, ReferenceError, SyntaxError, URIError, EvalError].map(
    (T) => new T("message"),
  ),
  new AggregateError([1], "error"),
];
assert.equal(rich.length, defaultJSONYPlugins.length);
for (const adapter of adapters) {
  const id = adapter.id;
  for (const mode of ["plain", "self", "external"]) {
    const options =
      mode === "plain" ? {} : { dictionary: d, ...(mode === "external" ? { external: d.fingerprint } : {}) };
    const c = adapter.create(options);
    const r = mode === "self" ? adapter.create({ registry: dictionaries([restored, next]) }) : c;
    for (const x of rich)
      test(id + " " + mode + " " + x.constructor.name, () => {
        const doc = [x, x];
        const b = c.encode(doc);
        assert.deepEqual(c.encode(doc), b);
        const y = r.decode(b);
        assert(Array.isArray(y));
        assert.equal(y[0], y[1]);
        assert.equal(y[0].constructor, x.constructor);
        assert.deepEqual(y[0], x);
        if (x instanceof AggregateError) assert.deepEqual((y[0] as AggregateError).errors, x.errors);
      });
    test(id + " " + mode + " edge values and aliases", () => {
      for (const x of [
        null,
        true,
        false,
        "",
        undefined,
        NaN,
        -0,
        Infinity,
        -Infinity,
        1.25,
        Number.MAX_SAFE_INTEGER,
        2 ** 53,
        Number.MAX_VALUE,
        0n,
        -1n,
        2n ** 145n,
        -(2n ** 169n),
        [null, undefined, {}, []],
        { a: undefined },
        Object.assign(Object.create(null), { z: 2 }),
      ]) {
        const y = r.decode(c.encode(x));
        assert.deepEqual(y, x && typeof x === "object" && Object.getPrototypeOf(x) === null ? { ...x } : x);
      }
      const m = new Map(),
        s = new Set(),
        a: unknown[] = [];
      const root = { m, s, a };
      a.push(a, root);
      m.set(m, root);
      s.add(root);
      const y = r.decode(c.encode(root)) as typeof root;
      assert.equal(y.a[0], y.a);
      assert.equal(y.a[1], y);
      assert(y.s.has(y));
      assert.equal(y.m.get(y.m), y);
      const doc = withJSONYMeta(1, { currency: "USD", extra: { name: "a" } });
      assert.deepEqual(r.decodeDocument(c.encodeDocument(doc)), doc);
    });
    test(id + " " + mode + " view boundaries", () => {
      const buf = new ArrayBuffer(16);
      const u = new Uint8Array(buf, 4, 4);
      u[0] = 42;
      const v = new DataView(buf, 3, 8);
      assert.throws(() => c.encode(u));
      assert.throws(() => c.encode(Buffer.allocUnsafe(12).subarray(1, 3)));
      const b = adapter.create({ ...options, views: "full" }).encode([u, v, new Uint8Array(buf.slice(0))]);
      u[0] = 0;
      const [x, y, z] = r.decode(b) as [Uint8Array, DataView, Uint8Array];
      assert.equal(x[0], 42);
      assert.equal(x.buffer, y.buffer);
      assert.equal(x.byteOffset, 4);
      assert.equal(y.byteOffset, 3);
      assert.notEqual(x.buffer, z.buffer);
      x[0] = 18;
      assert.equal(y.getUint8(1), 18);
      assert.equal(u[0], 0);
      assert.equal((r.decode(b) as [Uint8Array])[0][0], 42);
    });
    test(id + " " + mode + " notation, exotic keys and ordering", () => {
      const data = {
        name: "a",
        unknown: 1,
        "01": 2,
        ["__proto__"]: 3,
        constructor: 4,
        prototype: 5,
        1: 6,
        2: 7,
        "": 8,
        λ: 9,
        "~z": "x",
        _bsontype: "a",
        $v: 5,
        $a: [],
        $m: { type: "object" },
        nested: { $m: { type: "bigint" }, $v: "12" },
      };
      assert.throws(() => c.encode(data));
      for (const notation of [{ prefix: "@" }, { keys: { meta: "__m", array: "__a", value: "__v" } }]) {
        const j = adapter.create({ ...options, ...notation }),
          b = j.encode(data);
        assert.throws(() => r.decode(b));
        const result = j.decode(b);
        assert.deepEqual(result, data);
        assert.deepEqual(Object.keys(result), Object.keys(data));
        assert.equal(JSON.stringify(result), JSON.stringify(data));
      }
    });
    test(id + " " + mode + " invalid values and limits", () => {
      for (const x of [
        new Date(NaN),
        Array(1),
        Symbol(),
        () => 1,
        {
          get x() {
            throw Error();
          },
        },
        "\ud800",
      ])
        assert.throws(() => c.encode(x));
      const bytes = c.encode({ name: "x", items: [1, 2, 3] });
      for (let i = 0; i < bytes.length; i++) assert.throws(() => r.decode(bytes.subarray(0, i)));
      for (const limits of [{ bytes: 2 }, { nodes: 2 }, { collection: 2 }, { keyLength: 1 }, { depth: 1 }])
        assert.throws(() => adapter.create({ ...options, limits }).decode(bytes));
      for (const other of adapters.filter((x) => x !== adapter))
        assert.throws(() => other.create(options).decode(bytes));
    });
    test(id + " " + mode + " deterministic generated order", () => {
      let seed = 12345;
      for (let n = 0; n < 50; n++) {
        const x = {};
        for (let i = 0; i < 20; i++) {
          seed = (1664525 * seed + 1013904223) >>> 0;
          const key = seed % 2 ? d.name(seed % d.size) : "x" + seed;
          if (!key.startsWith("$"))
            Object.defineProperty(x, key, { value: i, enumerable: true, configurable: true });
        }
        const copy = r.decode(c.encode(x));
        assert.deepEqual(Object.keys(copy as object), Object.keys(x));
        assert.deepEqual(copy, x);
      }
    });
  }
  test(id + " registry, recovery and context", () => {
    const b = adapter.create({ dictionary: d }).encode({ name: 1 });
    assert.throws(
      () => adapter.decode(b),
      (e) =>
        e instanceof Error &&
        "code" in e &&
        "fingerprint" in e &&
        e.code === "JSONY_DICTIONARY_NOT_FOUND" &&
        e.fingerprint === d.fingerprint,
    );
    assert.throws(() => adapter.create({ dictionary: next }).decode(b));
    assert.deepEqual(adapter.create({ dictionary: next, registry: dictionaries([restored]) }).decode(b), {
      name: 1,
    });
    assert.throws(() => adapter.create({ dictionary: d, external: next.fingerprint }));
    assert.throws(() =>
      adapter.decode(adapter.create({ dictionary: d, external: d.fingerprint }).encode({ name: 1 })),
    );
  });
  test(id + " explicit custom type and materialization", async () => {
    class Point {
      x: unknown;
      constructor(x: unknown) {
        this.x = x;
      }
    }
    const semantic = "example:Point:1";
    const codec = adapter.create({
      dictionary: d,
      plugins: [
        {
          name: "Point",
          semantic,
          accepts: (x) => x instanceof Point,
          toJSONY: (x, c) => ({ $m: { type: "object", plugin: semantic }, x: c!.encode((x as Point).x) }),
          create: (node, c) => new Point(c.decode(Reflect.get(node, "x"))),
        },
      ],
    });
    const x = new Point(3);
    const b = codec.encode([x, x]);
    const copy = codec.decode(b);
    assert(Array.isArray(copy));
    assert.equal(copy[0], copy[1]);
    assert.deepEqual(copy[0], x);
    const doc = await JSONY.asyncEncode(Promise.resolve(new Date(42)));
    assert.deepEqual(adapter.decode(adapter.encodeDocument(JSONY.annotate(doc))), new Date(42));
  });
}
