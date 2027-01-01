// FILE: packages/core/src/impl-v1/graph.generated.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { js4y, y4js, y4json } from "../index.ts";

// Bijection checks both accidental splitting and accidental merging, including cycles.
function topology(source: unknown, target: unknown): void {
  const forward = new Map<object, object>(),
    reverse = new Map<object, object>();
  const queue: [unknown, unknown, string][] = [[source, target, "$"]];
  while (queue.length) {
    const [left, right, path] = queue.pop() as [unknown, unknown, string];
    if (left === null || typeof left !== "object") {
      assert.ok(Object.is(left, right), path);
      continue;
    }
    assert.ok(right !== null && typeof right === "object", path);
    if (forward.has(left)) {
      assert.equal(forward.get(left), right, path);
      continue;
    }
    assert.equal(reverse.has(right), false, `merged nodes ${path}`);
    forward.set(left, right);
    reverse.set(right, left);
    assert.equal(Array.isArray(left), Array.isArray(right), path);
    assert.deepEqual(Object.keys(left), Object.keys(right), path);
    for (const key of Object.keys(left))
      queue.push([
        (left as Record<string, unknown>)[key],
        (right as Record<string, unknown>)[key],
        `${path}.${key}`,
      ]);
  }
}
for (const seed of [1, 7, 42, 65537, 0xffffffff])
  for (const size of [2, 9, 40, 120])
    test(`graph topology seed=${seed} nodes=${size}`, () => {
      let state = seed >>> 0;
      const random = () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state;
      };
      const nodes: (unknown[] | Record<string, unknown>)[] = Array.from({ length: size }, (_, i) =>
        i % 3 ? {} : [],
      );
      nodes.forEach((node, i) => {
        const values = [
          nodes[(i + 1) % size],
          nodes[random() % size],
          nodes[random() % size],
          i % 2 ? NaN : -0,
        ];
        if (Array.isArray(node)) node.push(...values);
        else
          values.forEach((value, key) => {
            node[`edge${key}`] = value;
          });
      });
      const document = js4y(nodes);
      topology(nodes, y4js(JSON.parse(JSON.stringify(document))));
      assert.deepEqual(js4y(nodes), document);
      assert.throws(() => y4json(document), /projection/);
    });
for (const width of [100, 1000, 10000])
  test(`wide shared graph ${width}`, () => {
    const child = { n: 1 };
    const value = Array.from({ length: width }, () => child);
    const result = y4js(js4y(value)) as unknown[];
    assert.equal(result.length, width);
    assert.ok(result.every((item) => item === result[0]));
  });
