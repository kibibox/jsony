// FILE: packages/core/src/impl-v1/facade.graph.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { JSONY, type JSONYNode, js4y, y4js } from "../index.ts";

function round(value: unknown): unknown {
  return y4js(JSONY.document.parse(JSONY.document.stringify(value)));
}
function topology(a: unknown, b: unknown): void {
  const forward = new Map<object, object>(),
    reverse = new Map<object, object>();
  const queue: [unknown, unknown][] = [[a, b]];
  while (queue.length) {
    const [left, right] = queue.pop() ?? assert.fail("empty queue");
    if (left === null || typeof left !== "object") {
      assert.ok(Object.is(left, right));
      continue;
    }
    assert.ok(right !== null && typeof right === "object");
    if (forward.has(left)) {
      assert.equal(forward.get(left), right);
      continue;
    }
    assert.equal(reverse.has(right), false);
    forward.set(left, right);
    reverse.set(right, left);
    assert.equal(Object.getPrototypeOf(right), Object.getPrototypeOf(left));
    if (left instanceof Map) {
      assert.ok(right instanceof Map);
      assert.equal(left.size, right.size);
      const entries = [...right];
      [...left].forEach(([k, v], i) => {
        queue.push([k, entries[i]?.[0]], [v, entries[i]?.[1]]);
      });
    } else if (left instanceof Set) {
      assert.ok(right instanceof Set);
      assert.equal(left.size, right.size);
      const entries = [...right];
      [...left].forEach((v, i) => {
        queue.push([v, entries[i]]);
      });
    } else {
      assert.deepEqual(Object.keys(left), Object.keys(right));
      for (const k of Object.keys(left))
        queue.push([(left as Record<string, unknown>)[k], (right as Record<string, unknown>)[k]]);
    }
  }
}
for (const position of [0, 1, 3])
  for (const value of [null, true, 42, "文", [], {}])
    test(`graph: array self position=${position} payload=${JSON.stringify(value)}`, () => {
      const a: unknown[] = [value, value, value];
      a.splice(position, 0, a);
      topology(a, round(a));
    });
const patterns = ["oo", "aa", "oa", "ao", "om", "mo", "as", "sa", "ma", "am", "so", "os"];
function container(kind: string): object {
  return kind === "a" ? [] : kind === "m" ? new Map() : kind === "s" ? new Set() : {};
}
function edge(value: object, child: object): void {
  if (Array.isArray(value)) value.push(child, child);
  else if (value instanceof Map) value.set(child, child);
  else if (value instanceof Set) value.add(child);
  else Object.assign(value, { next: child, again: child });
}
for (const pattern of patterns)
  for (const length of [2, 3, 4, 8])
    test(`graph: cyclic ${pattern} length=${length}`, () => {
      const nodes = Array.from({ length }, (_, i) => container(pattern[i % pattern.length] ?? "o"));
      nodes.forEach((node, i) => {
        edge(node, nodes[(i + 1) % length] ?? assert.fail("node"));
      });
      topology(nodes[0], round(nodes[0]));
    });
for (const shape of ["o", "a", "m", "s"])
  for (const count of [1, 2, 5, 20])
    test(`graph: shared cyclic child shape=${shape} refs=${count}`, () => {
      const root: { refs: object[]; child: object } = { refs: [], child: container(shape) };
      edge(root.child, root);
      root.refs = Array.from({ length: count }, () => root.child);
      topology(root, round(root));
    });
const views = [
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
];
for (const View of views)
  for (const offset of [0, 1, 3])
    test(`graph: cyclic shared ${View.name} buffer offset=${offset}`, () => {
      const buffer = new ArrayBuffer(128),
        a = new View(buffer, offset * View.BYTES_PER_ELEMENT, 3),
        b = new DataView(buffer, 1, 20);
      const root: { buffer: ArrayBuffer; a: typeof a; b: DataView; again: typeof a; self?: unknown } = {
        buffer,
        a,
        b,
        again: a,
      };
      root.self = root;
      const result = round(root) as typeof root;
      assert.equal(result.self, result);
      assert.equal(result.a, result.again);
      assert.equal(result.a.buffer, result.buffer);
      assert.equal(result.b.buffer, result.buffer);
      assert.equal(result.a.byteOffset, a.byteOffset);
      assert.notEqual(result.buffer, buffer);
    });
for (const Kind of [Error, TypeError, RangeError, ReferenceError, SyntaxError, URIError, EvalError])
  test(`graph: cyclic ${Kind.name} cause with shared Date`, () => {
    const date = new Date(0),
      error = new Kind("x"),
      root = { date, again: date, error };
    Object.defineProperty(error, "cause", { value: root });
    const result = round(root) as typeof root;
    assert.equal(result.error.cause, result);
    assert.equal(result.date, result.again);
    assert.equal(result.date.getTime(), 0);
  });
for (const kind of ["dangling", "duplicate", "empty", "external"])
  for (const location of ["object", "array"])
    test(`graph: malformed ${kind} refs in ${location}`, () => {
      const ref: JSONYNode = {
        $m: { type: "reference", local: true },
        $v: kind === "empty" ? " " : "missing",
      };
      let doc: JSONYNode =
        location === "object"
          ? { $m: { type: "object", id: "root" }, ref }
          : { $m: { type: "array", id: "root" }, $a: [ref] };
      if (kind === "duplicate")
        doc = {
          $m: { type: "array" },
          $a: [{ $m: { type: "object", id: "same" } }, { $m: { type: "object", id: "same" } }],
        };
      if (kind === "external")
        doc = { $m: { type: "object", id: "missing" }, ref: { $m: { type: "reference" }, $v: "missing" } };
      for (let i = 0; i < 2; i++)
        assert.throws(() => y4js(JSONY.document.parse(JSON.stringify(doc))), TypeError);
    });
for (const style of ["self", "mutual", "array", "object", "map", "fresh"])
  test(`graph: aware recursive ${style} rejects boundedly`, () => {
    class A {
      toJSONY(): JSONYNode {
        if (style === "fresh") return JSONY.enrich(new A());
        if (style === "self") return this as unknown as JSONYNode;
        return js4y(
          style === "array" ? [a] : style === "object" ? { a } : style === "map" ? new Map([[a, a]]) : b,
        );
      }
    }
    class B {
      toJSONY(): JSONYNode {
        return js4y(a);
      }
    }
    const a = new A(),
      b = new B();
    assert.throws(() => JSONY.enrich(a), TypeError);
  });
test("graph: shared DAG ingress does not expand an exponential JSON tree first", () => {
  let inspections = 0;
  let value: object = new Proxy(
    { n: 1 },
    {
      ownKeys(target) {
        inspections++;
        return Reflect.ownKeys(target);
      },
    },
  );
  for (let i = 0; i < 12; i++) value = { left: value, right: value };
  const result = round(value) as { left: unknown; right: unknown };
  assert.equal(result.left, result.right);
  assert.ok(inspections < 100, `repeated leaf inspection: ${inspections}`);
});
for (const kind of ["Map", "Set"])
  test(`graph: direct ${kind} self identity`, () => {
    if (kind === "Map") {
      const value = new Map<unknown, unknown>();
      value.set(value, value);
      const result = round(value) as typeof value;
      assert.equal(result.get(result), result);
    } else {
      const value = new Set<unknown>();
      value.add(value);
      const result = round(value) as typeof value;
      assert.ok(result.has(result));
    }
  });
for (const container of ["object", "array"])
  test(`graph: aware self-contained cycle rebasing in ${container}`, () => {
    class A {
      toJSONY() {
        const self: { self?: unknown } = {};
        self.self = self;
        return js4y(self);
      }
    }
    const a = new A(),
      b = new A();
    const source = container === "array" ? [a, a, b] : { first: a, again: a, second: b };
    const restored = round(source) as unknown;
    const values = Object.values(restored as object) as { self: unknown }[];
    assert.equal(values[0], values[1]);
    assert.notEqual(values[0], values[2]);
    assert.equal(values[0]?.self, values[0]);
    assert.equal(values[2]?.self, values[2]);
  });
