// FILE: packages/core/src/plugin/index.test.unit.ts
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import test from "node:test";
import { defaultJSONYPlugins, JSONY, type JSONYPlugin, js4y, json4y, y4js } from "../index.ts";

const order = [
  "Date",
  "RegExp",
  "Map",
  "Set",
  "URL",
  "URLSearchParams",
  "ArrayBuffer",
  "SharedArrayBuffer",
  "DataView",
  "Int8Array",
  "Uint8Array",
  "Uint8ClampedArray",
  "Int16Array",
  "Uint16Array",
  "Int32Array",
  "Uint32Array",
  "Float32Array",
  "Float64Array",
  "BigInt64Array",
  "BigUint64Array",
  "Error",
  "TypeError",
  "RangeError",
  "ReferenceError",
  "SyntaxError",
  "URIError",
  "EvalError",
  "AggregateError",
];
test("standard plugin order is an explicit compatibility contract", () => {
  assert.deepEqual(
    defaultJSONYPlugins.map((p) => p.name),
    order,
  );
  assert.equal(new Set(defaultJSONYPlugins.map((p) => p.name)).size, order.length);
  assert.equal(new Set(defaultJSONYPlugins.map((p) => p.semantic)).size, order.length);
  assert.ok(Object.isFrozen(defaultJSONYPlugins));
  assert.ok(defaultJSONYPlugins.every(Object.isFrozen));
});
test("defaults omitted versus explicit replacement and kernel-only", () => {
  assert.ok(y4js(js4y(new Date(0))) instanceof Date);
  assert.throws(() => js4y(new Date(0), { plugins: [] }), /unsupported/);
  const custom: JSONYPlugin = {
    name: "custom",
    accepts: (v) => v instanceof Date,
    toJSONY: () => json4y("custom"),
  };
  assert.equal(y4js(js4y(new Date(0), { plugins: [custom] })), "custom");
});
const samples: [string, unknown][] = [
  ["Date", new Date(0)],
  ["RegExp", /x/g],
  ["Map", new Map()],
  ["Set", new Set()],
  ["URL", new URL("https://example.test")],
  ["URLSearchParams", new URLSearchParams()],
  ["ArrayBuffer", new ArrayBuffer(0)],
  ["SharedArrayBuffer", new SharedArrayBuffer(0)],
  ["DataView", new DataView(new ArrayBuffer(0))],
  ["Int8Array", new Int8Array(0)],
  ["Uint8Array", new Uint8Array(0)],
  ["Uint8ClampedArray", new Uint8ClampedArray(0)],
  ["Int16Array", new Int16Array(0)],
  ["Uint16Array", new Uint16Array(0)],
  ["Int32Array", new Int32Array(0)],
  ["Uint32Array", new Uint32Array(0)],
  ["Float32Array", new Float32Array(0)],
  ["Float64Array", new Float64Array(0)],
  ["BigInt64Array", new BigInt64Array(0)],
  ["BigUint64Array", new BigUint64Array(0)],
  ["Error", new Error("x")],
  ["TypeError", new TypeError("x")],
  ["RangeError", new RangeError("x")],
  ["ReferenceError", new ReferenceError("x")],
  ["SyntaxError", new SyntaxError("x")],
  ["URIError", new URIError("x")],
  ["EvalError", new EvalError("x")],
  ["AggregateError", new AggregateError([], "x")],
];
for (const [name, value] of samples)
  test(`exact overlap: ${name}`, () => {
    assert.deepEqual(
      defaultJSONYPlugins.filter((p) => p.accepts(value)).map((p) => p.name),
      [name],
    );
  });
const unsupported: [string, () => unknown][] = [
  ["Buffer", () => Buffer.from([1, 2])],
  ["Blob", () => new Blob(["x"])],
  ["File", () => new File(["x"], "x.txt")],
  ["WeakMap", () => new WeakMap()],
  ["WeakSet", () => new WeakSet()],
  ["WeakRef", () => new WeakRef({})],
  ["FinalizationRegistry", () => new FinalizationRegistry(() => {})],
  ["Promise", () => Promise.resolve(1)],
  ["Function", () => () => {}],
  ["Symbol", () => Symbol("x")],
  [
    "ReadableStream",
    () =>
      new ReadableStream({
        start(c) {
          c.close();
        },
      }),
  ],
  ["Request", () => new Request("https://example.test")],
  ["Response", () => new Response("x")],
  ["Headers", () => new Headers({ a: "b" })],
  ["FormData", () => new FormData()],
  ["WebAssembly.Memory", () => new WebAssembly.Memory({ initial: 0 })],
];
for (const [name, make] of unsupported)
  test(`standard set explicitly unsupported: ${name}`, () => {
    const value = make();
    assert.deepEqual(
      defaultJSONYPlugins.filter((p) => p.accepts(value)),
      [],
    );
    assert.throws(() => js4y(value), /unsupported/);
  });
test("File is never claimed by Blob and Buffer never by Uint8Array", () => {
  assert.ok(new File([], "x") instanceof Blob);
  assert.ok(Buffer.alloc(1) instanceof Uint8Array);
  assert.equal(
    defaultJSONYPlugins.some((p) => p.accepts(new File([], "x"))),
    false,
  );
  assert.equal(
    defaultJSONYPlugins.some((p) => p.accepts(Buffer.alloc(1))),
    false,
  );
});
test("cross-plugin cycle with Map, Set, Error, Date and views", () => {
  const date = new Date(0),
    buffer = new ArrayBuffer(16),
    view = new Uint8Array(buffer, 2, 4),
    map = new Map<unknown, unknown>(),
    set = new Set<unknown>(),
    error = new Error("x");
  const root = { date, buffer, view, map, set, error };
  map.set(root, set);
  set.add(error);
  Object.defineProperty(error, "cause", { value: root });
  const result = y4js(js4y(root)) as typeof root;
  assert.equal(result.map.get(result), result.set);
  assert.ok(result.set.has(result.error));
  assert.equal(result.error.cause, result);
  assert.equal(result.view.buffer, result.buffer);
  assert.ok(result.date instanceof Date);
});
test("ordinary proxy transparency is not a proxy serialization promise", () => {
  const target = { a: 1 },
    proxy = new Proxy(target, {});
  assert.deepEqual(y4js(js4y(proxy)), target);
  // JavaScript has no portable isProxy; identity/traps/revocation are not preserved.
  const { proxy: revoked, revoke } = Proxy.revocable({}, {});
  revoke();
  assert.throws(() => js4y(revoked), TypeError);
});
test("CryptoKey is explicitly unsupported, not a serializable authority", async () => {
  const key = await crypto.subtle.importKey("raw", new Uint8Array(16), { name: "AES-GCM" }, false, [
    "encrypt",
  ]);
  assert.equal(
    defaultJSONYPlugins.some((p) => p.accepts(key)),
    false,
  );
  assert.throws(() => js4y(key), /unsupported/);
});
test("WebAssembly executable module and instance are explicitly unsupported", () => {
  const module = new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]));
  for (const value of [module, new WebAssembly.Instance(module)])
    assert.throws(() => js4y(value), /unsupported/);
});

test("facade ecosystem order freezes sync standards then async policies", () => {
  assert.deepEqual(
    JSONY.document.defaultPlugins.map((p) => p.name),
    [
      ...order,
      "Blob",
      "File",
      "Buffer",
      "Promise",
      "ReadableStream",
      "WritableStream",
      "TransformStream",
      "Request",
      "Response",
      "CryptoKey",
      "WebAssemblyModule",
      "WebAssemblyMemory",
      "WebAssemblyInstance",
      "WeakMap",
      "WeakSet",
    ],
  );
  assert.ok(Object.isFrozen(JSONY.document.defaultPlugins));
  assert.ok(JSONY.document.defaultPlugins.every(Object.isFrozen));
  assert.equal(
    new Set(JSONY.document.defaultPlugins.map((p) => p.name)).size,
    JSONY.document.defaultPlugins.length,
  );
  const identities = JSONY.document.defaultPlugins.flatMap((p) => (p.semantic ? [p.semantic] : []));
  assert.equal(new Set(identities).size, identities.length);
});
