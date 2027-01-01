// FILE: packages/core/src/impl-v1/async.sync-laws.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { JSONY, type JSONYNode, y4js } from "../index.ts";

const samples: [string, () => object][] = [
  ["Date", () => new Date(123)],
  ["RegExp", () => /λ/gu],
  ["Map", () => new Map([["x", 1]])],
  ["Set", () => new Set([1, 2])],
  ["URL", () => new URL("https://example.test/a?q=λ")],
  ["URLSearchParams", () => new URLSearchParams("a=1&a=2")],
  ["ArrayBuffer", () => new Uint8Array([1, 2]).buffer],
  ["SharedArrayBuffer", () => new SharedArrayBuffer(2)],
  ["DataView", () => new DataView(new ArrayBuffer(8), 2, 4)],
  ["Int8Array", () => new Int8Array([-128, 127])],
  ["Uint8Array", () => new Uint8Array([0, 255])],
  ["Uint8ClampedArray", () => new Uint8ClampedArray([0, 256])],
  ["Int16Array", () => new Int16Array([-32768, 32767])],
  ["Uint16Array", () => new Uint16Array([0, 65535])],
  ["Int32Array", () => new Int32Array([-2147483648, 2147483647])],
  ["Uint32Array", () => new Uint32Array([0, 4294967295])],
  ["Float32Array", () => new Float32Array([-0, NaN, Infinity])],
  ["Float64Array", () => new Float64Array([-0, NaN, -Infinity])],
  ["BigInt64Array", () => new BigInt64Array([-1n, 9223372036854775807n])],
  ["BigUint64Array", () => new BigUint64Array([0n, 18446744073709551615n])],
  ["Error", () => new Error("x")],
  ["TypeError", () => new TypeError("x")],
  ["RangeError", () => new RangeError("x")],
  ["ReferenceError", () => new ReferenceError("x")],
  ["SyntaxError", () => new SyntaxError("x")],
  ["URIError", () => new URIError("x")],
  ["EvalError", () => new EvalError("x")],
  ["AggregateError", () => new AggregateError([new Error("nested")], "x")],
];
for (const [name, make] of samples) {
  test(`${name} async enrich equals sync canonical result`, async () => {
    const v = make();
    assert.deepEqual(await JSONY.asyncEnrich(v), JSONY.enrich(v));
  });
  test(`${name} async stringify equals sync text`, async () => {
    const v = make();
    assert.equal(await JSONY.asyncStringify(v), JSONY.document.stringify(v));
  });
  for (const shape of ["promise-diamond", "promise-parent", "map-self"])
    test(`[graph] ${name} async ${shape}`, async () => {
      const v = make();
      let x: any;
      if (shape === "promise-diamond") x = { v, p: Promise.resolve(v), q: Promise.resolve(v) };
      else if (shape === "promise-parent") {
        x = [v, v];
        x.push(Promise.resolve(x));
      } else {
        x = new Map();
        x.set(v, Promise.resolve(v));
        x.set("self", Promise.resolve(x));
      }
      const r: any = y4js(await JSONY.asyncEnrich(x));
      if (shape === "promise-diamond") {
        assert.equal(r.v, r.p);
        assert.equal(r.p, r.q);
        assert.deepEqual(r.v, y4js(JSONY.enrich(v)));
      } else if (shape === "promise-parent") {
        assert.equal(r[0], r[1]);
        assert.equal(r[2], r);
      } else {
        const key = [...r.keys()][0];
        assert.equal(r.get(key), key);
        assert.equal(r.get("self"), r);
      }
    });
  test(`[adversarial] ${name} malformed async canonical ingress`, async () => {
    const n = JSONY.enrich(make());
    const bad = { ...n, $m: { ...n.$m, type: "unknown" } } as unknown as JSONYNode;
    await assert.rejects(JSONY.asyncEnrich(bad));
    await assert.rejects(JSONY.asyncStringify(bad));
  });
}
test("async laws over 500 deterministic mixed JSON trees", async () => {
  let state = 0x1337;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state;
  };
  function tree(depth: number): any {
    if (!depth) return [null, true, false, -0, next() / 17, "λ\u0000"][next() % 6];
    const n = next() % 4;
    return next() % 2
      ? Array.from({ length: n }, () => tree(depth - 1))
      : Object.fromEntries(
          Array.from({ length: n }, (_, i) => [i % 2 ? "__proto__" : `k${i}`, tree(depth - 1)]),
        );
  }
  for (let i = 0; i < 500; i++) {
    const x = tree(4);
    assert.deepEqual(await JSONY.asyncEnrich(x), JSONY.enrich(x), `seed=4919 index=${i}`);
    assert.equal(await JSONY.asyncStringify(x), JSONY.document.stringify(x), `seed=4919 index=${i}`);
  }
});
test("async canonical metadata retains negative zero and protocol-looking data", async () => {
  const x = {
    $m: {
      type: "object" as const,
      permissions: { delete: "urn:example:allowed-by:pin" },
      zero: -0,
      nested: { $m: { $v: 1 } },
    },
  };
  assert.equal(await JSONY.asyncEnrich(x), x);
  assert.equal(await JSONY.asyncStringify(x), JSONY.document.stringify(x));
});
for (const mode of ["direct-and-promised", "view-first", "overlapping-views", "cyclic-owner"])
  test(`[graph] async shared backing buffer ${mode}`, async () => {
    const buffer = new ArrayBuffer(16),
      a = new Uint8Array(buffer, 2, 8),
      b = new DataView(buffer, 4, 4);
    const root: any =
      mode === "view-first"
        ? { a, b, buffer: Promise.resolve(buffer) }
        : { buffer, a, b, again: Promise.resolve(a) };
    if (mode === "cyclic-owner") root.parent = Promise.resolve(root);
    const r: any = y4js(await JSONY.asyncEnrich(root));
    assert.equal(r.a.buffer, r.buffer);
    assert.equal(r.b.buffer, r.buffer);
    assert.equal(r.a.byteOffset, 2);
    assert.equal(r.b.byteOffset, 4);
    if (r.again) assert.equal(r.a, r.again);
    if (r.parent) assert.equal(r.parent, r);
  });
