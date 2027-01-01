// FILE: packages/core/src/jsony.test.unit.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import type { JSONYMeta, JSONValue, JSONYNode, JSONYAware, JSONYInput, JSONYPlugin } from "./index.ts";
import {
  isJSONY,
  js4y,
  json4y,
  normalizeJSONY,
  validateJSONY,
  withJSONYMeta,
  y4js,
  y4json,
} from "./index.ts";

function json(value: unknown): JSONYNode {
  return json4y(value as JSONValue);
}
function normalize(value: unknown): JSONYNode {
  return normalizeJSONY(value as JSONYInput);
}
const corpus: JSONValue[] = [
  null,
  true,
  false,
  "",
  "John",
  "é🧬漢字\u0000\ud800",
  0,
  -0,
  1,
  -1,
  0.1,
  Number.MIN_VALUE,
  Number.MAX_VALUE,
  Number.MAX_SAFE_INTEGER,
  [],
  {},
  [[], {}, null],
  { mixed: [1, "two", { flag: false }] },
  JSON.parse('{"__proto__":{"safe":true},"constructor":"value"}'),
];
let seed = 123456789;
function random(): number {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed;
}
function generated(depth: number): JSONValue {
  const kind = random() % (depth ? 6 : 4);
  if (kind === 0) return null;
  if (kind === 1) return random() % 2 === 0;
  if (kind === 2) return (random() - 0x80000000) / 127;
  if (kind === 3) return `文${random()}🌱`;
  if (kind === 4) return Array.from({ length: random() % 5 }, () => generated(depth - 1));
  return Object.fromEntries(
    Array.from({ length: random() % 5 }, (_, i) => [`field${i}`, generated(depth - 1)]),
  );
}

test("JSON round-trip law across edge corpus and 500 seeded trees", () => {
  for (const value of [...corpus, ...Array.from({ length: 500 }, () => generated(5))]) {
    const encoded = json4y(value);
    validateJSONY(encoded);
    assert.deepEqual(y4json(encoded), value);
    assert.deepEqual(y4json(json4y(y4json(encoded))), value);
  }
});
test("fully annotated canonical shape and ordinary metadata", () => {
  assert.deepEqual(json4y({ name: "John", list: [null, 10, true] }), {
    $m: { type: "object" },
    name: { $m: { type: "string" }, $v: "John" },
    list: {
      $m: { type: "array" },
      $a: [
        { $m: { type: "null" }, $v: null },
        { $m: { type: "number" }, $v: 10 },
        { $m: { type: "boolean" }, $v: true },
      ],
    },
  });
  const enriched = withJSONYMeta(json4y({ a: 1 }), {
    exact: "type:customer",
    context: { nested: [true, { $example: "ordinary JSON" }] },
  });
  assert.equal(normalizeJSONY(enriched), enriched);
  assert.deepEqual(enriched.$m.context, { nested: [true, { $example: "ordinary JSON" }] });
  assert.deepEqual(y4json(enriched), { a: 1 });
  assert.notDeepEqual(json4y(y4json(enriched)), enriched);
  assert.deepEqual(y4json(json4y(y4json(enriched))), y4json(enriched));
});
test("JSON normalization converts; canonical normalization preserves identity", () => {
  for (const input of corpus) assert.deepEqual(normalizeJSONY(input), json4y(input));
  const node = json4y(["x"]);
  assert.equal(normalizeJSONY(node), node);
  assert.deepEqual(y4json({ a: 1 }), { a: 1 });
  assert.deepEqual(y4js([1, null]), [1, null]);
});
test("all domain dollar properties reject at every depth and boundary", () => {
  for (const key of ["$", "$m", "$a", "$v", "$meta", "$future"]) {
    for (const input of [{ [key]: 1 }, { outer: [{ deeper: { [key]: 1 } }] }]) {
      assert.throws(() => json(input), /JSONY/);
      assert.throws(() => normalize(input), /JSONY/);
      assert.throws(() => js4y(input), /JSONY/);
    }
  }
});
test("strict JSON rejects JS values, getters, cycles and lossy shapes", () => {
  class Custom {
    value = 1;
  }
  let invoked = false;
  const getter = {
    get value() {
      invoked = true;
      return 1;
    },
  };
  const cycle: Record<string, unknown> = {};
  cycle.self = cycle;
  const bad = [
    undefined,
    () => 1,
    Symbol("x"),
    1n,
    new Date(),
    new Custom(),
    NaN,
    Infinity,
    -Infinity,
    new Map(),
    new Set(),
    // biome-ignore lint/suspicious/noSparseArray: Verify rejection of actual array holes.
    [, 1],
    Object.assign([1], { extra: 2 }),
    { x: undefined },
    { [Symbol("x")]: 1 },
    Object.defineProperty({}, "hidden", { value: 1 }),
    getter,
    cycle,
  ];
  for (const value of bad) assert.throws(() => json(value), /JSONY/);
  assert.equal(invoked, false);
});
test("malformed canonical nodes and hybrids fail deterministically", () => {
  const bad: unknown[] = [
    null,
    {},
    [],
    { $m: null },
    { $m: {} },
    { $m: { type: "future" } },
    { $m: { type: { toString: null } } },
    { $m: { type: "string", jsNumber: true }, $v: { toString: null } },
    { $m: { type: "object" }, child: 1 },
    { $m: { type: "object" }, $a: [] },
    { $m: { type: "array" } },
    { $m: { type: "array" }, $a: {} },
    { $m: { type: "array" }, $a: [1] },
    { $m: { type: "number" }, $v: "1" },
    { $m: { type: "number" }, $v: Infinity },
    { $m: { type: "boolean" }, $v: 1 },
    { $m: { type: "null" }, $v: false },
    { $m: { type: "string" } },
    { $m: { type: "string" }, $v: "x", extra: 1 },
    { $m: { type: "reference" }, $v: " " },
    { $m: { type: "reference" }, $v: 1 },
    { $m: { type: "string", context: undefined }, $v: "x" },
    { $m: { type: "string", exact: 1 }, $v: "x" },
    { $m: { type: "number", jsNumber: true }, $v: 1 },
    { $m: { type: "string", jsNumber: true }, $v: "not a number" },
    { $m: { type: "object", local: true } },
    { $m: { type: "null", id: "n1" }, $v: null },
    { $m: { type: "reference", local: false }, $v: "n1" },
  ];
  for (const value of bad) {
    assert.equal(isJSONY(value), false);
    assert.throws(() => validateJSONY(value), /JSONY/);
  }
  for (const value of bad.filter((value) => value && Object.hasOwn(value, "$m")))
    assert.throws(() => normalize(value), /JSONY/);
  assert.throws(() => normalize({ outer: json4y(1) }), /reserved/);
});
test("external anchors validate but never resolve or silently project", () => {
  const reference: JSONYNode = { $m: { type: "reference", exact: "type:image" }, $v: "blob:opaque-1" };
  assert.equal(isJSONY(reference), true);
  assert.equal(normalizeJSONY(reference), reference);
  assert.throws(() => y4json(reference), /projection/);
  assert.throws(() => y4js(reference), /application resolver/);
  const array: JSONYNode = { $m: { type: "array" }, $a: [json4y(1), reference, json4y(2)] };
  assert.throws(() => y4json(array), /projection/);
});
test("extended numbers survive JSON wire encoding and JS restoration", () => {
  for (const value of [NaN, Infinity, -Infinity, -0]) {
    const encoded = js4y(value);
    assert.equal(encoded.$m.type, "string");
    assert.ok(Object.is(y4js(JSON.parse(JSON.stringify(encoded))), value));
    assert.throws(() => y4json(encoded), /projection/);
  }
});
test("recursive and shared objects/arrays restore identity over JSON wire", () => {
  const shared = { value: 1 };
  const source: Record<string, unknown> = { a: shared, b: shared };
  const array: unknown[] = [source];
  array.push(array);
  source.self = source;
  source.array = array;
  const encoded = js4y(source);
  const restored = y4js(JSON.parse(JSON.stringify(encoded))) as typeof source;
  assert.equal(restored.self, restored);
  assert.equal(restored.a, restored.b);
  const restoredArray = restored.array as unknown[];
  assert.equal(restoredArray[0], restored);
  assert.equal(restoredArray[1], restoredArray);
  assert.throws(() => y4json(encoded), /projection/);
});
test("forward local references, duplicate ids and dangling anchors", () => {
  const root: JSONYNode = {
    $m: { type: "array" },
    $a: [{ $m: { type: "reference", local: true }, $v: "later" }, { $m: { type: "object", id: "later" } }],
  };
  const restored = y4js(root) as unknown[];
  assert.equal(restored[0], restored[1]);
  assert.throws(() => validateJSONY({ $m: { type: "reference", local: true }, $v: "absent" }), /dangling/);
  assert.throws(
    () =>
      validateJSONY({
        $m: { type: "array" },
        $a: [{ $m: { type: "object", id: "x" } }, { $m: { type: "object", id: "x" } }],
      }),
    /duplicate/,
  );
  const cyclic: Record<string, unknown> = { $m: { type: "object" } };
  cyclic.self = cyclic;
  assert.throws(() => validateJSONY(cyclic), /cyclic document/);
});
test("JSONYAware output is validated; core never invokes toJSON", () => {
  class Aware implements JSONYAware {
    toJSONY(): JSONYNode {
      return withJSONYMeta(json4y("value"), { exact: "type:example" });
    }
  }
  class Invalid {
    toJSONY() {
      return { $m: { type: "object" }, raw: 1 };
    }
  }
  class ToJSON {
    toJSON() {
      throw new Error("must not invoke");
    }
  }
  assert.equal(JSON.stringify(new Aware()), "{}");
  assert.throws(() => JSON.stringify(new ToJSON()), /must not invoke/);
  assert.deepEqual(JSON.parse(JSON.stringify({ value: 42 })), { value: 42 });
  assert.equal(js4y(new Aware()).$m.exact, "type:example");
  assert.throws(() => js4y(new Invalid()), /canonical/);
  assert.throws(() => js4y(new ToJSON()), /unsupported/);
  assert.throws(() => json(new Aware()), /plain object/);
});
test("plugins validate output, cannot hijack built-ins or redefine grammar", () => {
  const bad: JSONYPlugin = {
    name: "bad",
    accepts: () => true,
    toJSONY: () => ({ $m: { type: "blob" }, $v: "x" }) as unknown as JSONYNode,
  };
  assert.throws(() => js4y(new Date(), { plugins: [bad] }), /structural type/);
  assert.deepEqual(js4y(1, { plugins: [bad] }), json4y(1));
  assert.throws(() => js4y(new Date(), { plugins: [bad, bad] }), /ambiguous/);
  const hybrid: JSONYPlugin = {
    ...bad,
    toJSONY: () => ({ $m: { type: "array" }, $a: [1] }) as unknown as JSONYNode,
  };
  assert.throws(() => js4y(new Date(), { plugins: [hybrid] }), /canonical/);
});
test("externalization boundary leaves a 100MB-style payload outside the document", () => {
  class Payload {
    readonly size = 100 * 1024 * 1024;
  }
  const external = new Map<string, unknown>();
  const plugin: JSONYPlugin = {
    name: "in-memory-payload",
    accepts: (value) => value instanceof Payload,
    toJSONY: (value) => {
      const anchor = "payload:1";
      external.set(anchor, value);
      return { $m: { type: "reference", exact: "type:image" }, $v: anchor };
    },
  };
  const payload = new Payload();
  const encoded = js4y(payload, { plugins: [plugin] });
  assert.equal(external.get("payload:1"), payload);
  assert.ok(JSON.stringify(encoded).length < 100);
  validateJSONY(encoded);
});
test("extension documents have isolated local graph anchors", () => {
  class Graph implements JSONYAware {
    toJSONY(): JSONYNode {
      const x: Record<string, unknown> = {};
      x.self = x;
      return js4y(x);
    }
  }
  const encoded = js4y([new Graph(), new Graph()]);
  const restored = y4js(encoded) as Record<string, unknown>[];
  assert.equal(restored[0]?.self, restored[0]);
  assert.equal(restored[1]?.self, restored[1]);
  assert.notEqual(restored[0], restored[1]);
});
test("metadata merges are additive, conflict-safe and immutable", () => {
  const original = json4y(1);
  const rich = withJSONYMeta(original, { context: { a: 1, b: 2 }, exact: "type:count" });
  assert.equal(original.$m.exact, undefined);
  assert.doesNotThrow(() => withJSONYMeta(rich, { context: { b: 2, a: 1 }, type: "number" }));
  for (const additions of [
    { type: "string" },
    { exact: "type:other" },
    { context: null },
    { id: "x" },
    { local: true },
    { jsNumber: true },
  ]) {
    assert.throws(() => withJSONYMeta(rich, additions), /conflict|reserved/);
  }
});
test("prototype-looking keys restore as data without prototype mutation", () => {
  const input = JSON.parse('{"__proto__":{"polluted":true},"constructor":"data"}');
  const restored = y4js(js4y(input));
  assert.deepEqual(restored, input);
  assert.equal(Object.getPrototypeOf(restored), Object.prototype);
  assert.equal(Object.hasOwn({}, "polluted"), false);
});

test("plain-object JSONYAware and repeated canonical array instances", () => {
  assert.deepEqual(js4y({ toJSONY: () => json4y("aware") }), json4y("aware"));
  assert.throws(() => js4y({ $bad: 1, toJSONY: () => json4y("aware") }), /reserved/);
  const child = json4y([1]);
  const root: JSONYNode = { $m: { type: "array" }, $a: [child, child] };
  assert.deepEqual(y4js(root), [[1], [1]]);
});

test("JS round-trip corpus and repeated primitive nodes", () => {
  for (const value of corpus) assert.deepEqual(y4js(js4y(value)), value);
  const child = json4y(1);
  assert.deepEqual(y4js({ $m: { type: "array" }, $a: [child, child] }), [1, 1]);
  class ArraySubclass extends Array<number> {}
  assert.throws(() => json(new ArraySubclass(1, 2)), /plain array/);
});
test("local and external anchors with the same text remain distinct", () => {
  const document: JSONYNode = {
    $m: { type: "array", id: "same" },
    $a: [{ $m: { type: "reference" }, $v: "same" }],
  };
  validateJSONY(document);
  assert.throws(() => y4js(document), /application resolver/);
});

test("metadata types exclude undefined consumer values", () => {
  // @ts-expect-error Metadata is ordinary JSON, including consumer fields.
  const invalid: JSONYMeta = { type: "null", consumer: undefined };
  assert.throws(() => validateJSONY({ $m: invalid, $v: null }), /finite JSON value/);
});
