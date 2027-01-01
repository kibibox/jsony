// FILE: packages/core/src/impl-v1/hypotheses.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import {
  JSONY,
  type JSONYNode,
  type JSONYArray,
  type JSONYObject,
  type JSONYPlugin,
  js4y,
  validateJSONY,
  withJSONYMeta,
  y4js,
} from "../index.ts";

function annotate(node: JSONYNode): JSONYNode {
  // Validate the completed document, not detached children whose refs belong to the root.
  const decorated = {
    ...node,
    $m: { ...node.$m, hypotheses: ["local working note", { related: "urn:example:concept:alpha" }] },
  } as JSONYNode;
  if (node.$m.type === "array")
    return { ...decorated, $a: (node as JSONYArray).$a.map(annotate) } as JSONYNode;
  if (node.$m.type === "object")
    return Object.fromEntries(
      Object.entries(decorated).map(([k, v]) => [k, k === "$m" ? v : annotate(v as JSONYNode)]),
    ) as JSONYNode;
  return decorated;
}
const cases: Record<string, () => { value: unknown; check(value: unknown): void }> = {
  self: () => {
    const x: { self?: unknown } = {};
    x.self = x;
    return { value: x, check: (v) => assert.equal((v as typeof x).self, v) };
  },
  mutual: () => {
    const a: { peer?: unknown } = {},
      b: { peer?: unknown } = {};
    a.peer = b;
    b.peer = a;
    return { value: a, check: (v) => assert.equal(((v as typeof a).peer as typeof b).peer, v) };
  },
  shared: () => {
    const child = { n: 1 };
    return {
      value: { a: child, b: child },
      check: (v) => assert.equal((v as { a: unknown; b: unknown }).a, (v as { a: unknown; b: unknown }).b),
    };
  },
  parentArray: () => {
    const a: unknown[] = [];
    a.push(a);
    return { value: a, check: (v) => assert.equal((v as unknown[])[0], v) };
  },
  map: () => {
    const m = new Map();
    m.set("self", m);
    return { value: m, check: (v) => assert.equal((v as Map<string, unknown>).get("self"), v) };
  },
  set: () => {
    const s = new Set();
    s.add(s);
    return { value: s, check: (v) => assert.equal([...(v as Set<unknown>)][0], v) };
  },
  typedBuffer: () => {
    const b = new ArrayBuffer(8);
    const a = new Uint8Array(b),
      c = new Int16Array(b);
    a[0] = 42;
    return {
      value: { a, c },
      check: (v) => {
        const x = v as { a: Uint8Array; c: Int16Array };
        assert.equal(x.a.buffer, x.c.buffer);
        assert.equal(x.a[0], 42);
      },
    };
  },
};
for (const [name, make] of Object.entries(cases))
  test(`hypotheses graph ${name}: every node including references retains identity`, async () => {
    const { value, check } = make();
    const node = annotate(JSONY.enrich(value));
    validateJSONY(node);
    const wire = JSONY.document.stringify(node);
    const parsed = JSONY.document.parse(wire);
    assert.deepEqual(parsed, node);
    check(y4js(parsed));
    assert.equal(await JSONY.asyncStringify(parsed), wire);
    assert.throws(() => JSONY.plain(parsed), /projection/);
  });
test("hypotheses on external references preserve anchors without resolving authority", () => {
  const node = withJSONYMeta(
    { $m: { type: "reference" }, $v: "urn:example:resource:alpha" },
    { hypotheses: ["may be relevant"] },
  );
  assert.deepEqual(JSONY.document.parse(JSONY.document.stringify(node)), node);
  assert.throws(() => y4js(node), /resolver/);
  assert.throws(() => JSONY.plain(node), /projection/);
});
test("contextual anchors do not satisfy missing payload refs or collide with real anchors", () => {
  const hypotheses = { $m: { type: "object", id: "a" } };
  assert.throws(
    () => validateJSONY({ $m: { type: "reference", local: true, hypotheses }, $v: "a" }),
    /dangling/,
  );
  const root: JSONYObject = {
    $m: { type: "object", id: "a", hypotheses },
    self: { $m: { type: "reference", local: true }, $v: "a" },
  };
  assert.equal((y4js(root) as { self: unknown }).self instanceof Object, true);
  const duplicate: JSONYObject = { ...root, child: { $m: { type: "object", id: "a", hypotheses } } };
  assert.throws(() => validateJSONY(duplicate), /duplicate/);
});
test("shared canonical object with context preserves in-memory restoration identity", () => {
  const child = withJSONYMeta(JSONY.enrich({ x: 1 }), { hypotheses: "shared" });
  const root: JSONYObject = { $m: { type: "object" }, a: child, b: child };
  assert.deepEqual(JSONY.plain(root), { a: { x: 1 }, b: { x: 1 } });
  const restored = y4js(root) as { a: unknown; b: unknown };
  assert.equal(restored.a, restored.b);
});
test("JSONYAware boundaries retain opaque context, never invoke contextual hooks", () => {
  class Aware {
    toJSONY() {
      return withJSONYMeta("checked", { hypotheses: { toJSONY: "not executable", exact: "not:type" } });
    }
  }
  const node = JSONY.enrich(new Aware());
  assert.deepEqual(node.$m.hypotheses, { toJSONY: "not executable", exact: "not:type" });
  assert.equal(y4js(node), "checked");
});
test("plugin boundary preserves hypotheses and rejects capabilities in context", () => {
  class Value {}
  const plugin: JSONYPlugin = {
    name: "context",
    accepts: (v) => v instanceof Value,
    toJSONY: () => withJSONYMeta(2, { hypotheses: ["note"] }),
  };
  const node = js4y(new Value(), { plugins: [plugin] });
  assert.deepEqual(node.$m.hypotheses, ["note"]);
  assert.throws(() =>
    js4y(new Value(), {
      plugins: [
        {
          ...plugin,
          toJSONY: () =>
            ({ $m: { type: "number", hypotheses: new WeakMap() }, $v: 2 }) as unknown as JSONYNode,
        },
      ],
    }),
  );
});
