// FILE: examples/run.ts
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { JSONY as J } from "@kibibox/jsony/native";
import { JSONY, isJSONY, defaultJSONYPlugins } from "@kibibox/jsony";
// Each fixture asserts the reconstructed shape and identity below.
const round = <T>(v: T) => J.parse(J.stringify(v)) as T;
const cases: Record<string, () => void | Promise<void>> = {
  basic() {
    assert.deepEqual(round({ ready: true }), { ready: true });
  },
  date() {
    assert.equal(round(new Date(123)).getTime(), 123);
  },
  references() {
    const person = { name: "Alice" };
    const result = round({ buyer: person, recipient: person });
    assert.equal(result.buyer, result.recipient);
    assert.notEqual(result.buyer, person);
  },
  cycles() {
    const a: unknown[] = [];
    a.push(a);
    const b = round(a);
    assert.equal(b[0], b);
  },
  collections() {
    const map = new Map();
    map.set(map, new Set([map]));
    const result = round(map);
    assert(result.get(result).has(result));
  },
  numbers() {
    for (const n of [NaN, -0, Infinity, -Infinity]) assert(Object.is(round(n), n));
  },
  binary() {
    const buffer = new ArrayBuffer(8);
    const bytes = new Uint8Array(buffer, 2, 3);
    bytes[0] = 83;
    const [a, b] = round([bytes, new DataView(buffer)] as const);
    assert.equal(a.buffer, b.buffer);
    assert.equal(b.getUint8(2), 83);
  },
  state() {
    const state = { panels: [{ selection: new Set(["a", "b"]), time: new Date(42) }] };
    assert.deepEqual(round(state), state);
  },
  document() {
    const doc = J.encode(new Date(0));
    assert.deepEqual(JSONY.document.parse(JSONY.document.stringify(new Date(0))), doc);
    assert(isJSONY(doc));
    assert.equal((J.decode(JSON.parse(JSON.stringify(doc))) as Date).getTime(), 0);
  },
  async plugins() {
    class Point {
      readonly x: number;
      constructor(x: number) {
        this.x = x;
      }
    }
    const semantic = "example:point:1";
    const point: import("@kibibox/jsony").JSONYPlugin = {
      name: "Point",
      semantic,
      accepts: (v) => v instanceof Point,
      toJSONY(p, ctx) {
        if (!ctx || !(p instanceof Point)) throw TypeError();
        return { $m: { type: "object", plugin: semantic }, x: ctx.encode(p.x) };
      },
      create(node, ctx) {
        if (!("x" in node)) throw TypeError();
        const x = ctx.decode(node.x as import("@kibibox/jsony").JSONYNode);
        if (typeof x !== "number" || !Number.isFinite(x) || Object.keys(node).length !== 2)
          throw new TypeError("invalid point");
        return new Point(x);
      },
    };
    const options = { plugins: [...defaultJSONYPlugins, point] };
    const compact = (await import("@kibibox/jsony")).JSONY.create(options);
    const pointValue = new Point(4);
    const copy = compact.parse(compact.stringify([pointValue, pointValue, undefined, 1n]));
    assert(Array.isArray(copy));
    assert.equal(copy[0], copy[1]);
    assert.deepEqual(copy[0], pointValue);
    const text = J.stringify(new Point(3), options);
    assert.throws(() => J.parse(text));
    assert.deepEqual(J.parse(text, options), new Point(3));
  },
  async materialize() {
    assert.equal(J.parse(await JSONY.document.asyncStringify(Promise.resolve(3))), 3);
  },
  validation() {
    assert.throws(() => J.parse("{"), SyntaxError);
    assert.throws(() => J.decode({ $m: { type: "number" }, $v: false }), TypeError);
    assert.throws(() => J.encode(Symbol()));
  },
  processes() {
    const run = (code: string, input?: string) =>
      execFileSync(
        process.execPath,
        ["--input-type=module", "-e", 'import {JSONY as j} from "@kibibox/jsony/native";' + code],
        { input, encoding: "utf8" },
      );
    const text = run("process.stdout.write(j.stringify(new Date(42)))");
    assert.equal(
      run('console.log(j.parse((await import("node:fs")).readFileSync(0,"utf8")).getTime())', text).trim(),
      "42",
    );
  },
  comparison() {
    const time = new Date(0);
    assert.equal(typeof JSON.parse(JSON.stringify(time)), "string");
    assert(round(time) instanceof Date);
  },
};
for (const key of process.argv[2] ? [process.argv[2]] : Object.keys(cases)) {
  assert(cases[key]);
  await cases[key]();
  console.log("PASS", key);
}
