// FILE: scripts/references.ts
import assert from "node:assert/strict";

// Trusted benchmark input only. Reserve one key, reject collisions.
// Read the original holder because Date.toJSON runs before the replacer.
type TextCodec = [(value: unknown) => string, (text: string) => unknown];
export function tagged(types: readonly string[], arrays = false): TextCodec {
  const has = (t: string) => types.includes(t);
  return [
    (x) =>
      JSON.stringify(x, function (k, v) {
        const a = this[k];
        if (a && typeof a === "object" && Object.hasOwn(a, "$t")) throw Error("reserved");
        if (has("date") && a instanceof Date) return { $t: "date", v: +a };
        if (has("big") && typeof a === "bigint") return { $t: "big", v: String(a) };
        if (has("void") && a === undefined) return { $t: "void" };
        if (has("num") && typeof a === "number" && (!Number.isFinite(a) || Object.is(a, -0)))
          return { $t: "num", v: Object.is(a, -0) ? "-0" : String(a) };
        if (has("bytes") && a instanceof Uint8Array)
          return {
            $t: "bytes",
            v: arrays ? [...a] : Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64"),
          };
        if (has("map") && a instanceof Map) return { $t: "map", v: [...a] };
        if (has("map") && a instanceof Set) return { $t: "set", v: [...a] };
        return v;
      }),
    (s) => {
      function revive(value: unknown): unknown {
        if (!value || typeof value !== "object") return value;
        const x = value as Record<string, unknown>;
        if (!x || typeof x !== "object") return x;
        switch (x.$t) {
          case "date":
            return new Date(x.v as number);
          case "big":
            return BigInt(x.v as string);
          case "void":
            return undefined;
          case "num":
            return Number(x.v);
          case "bytes":
            return new Uint8Array(arrays ? (x.v as number[]) : Buffer.from(x.v as string, "base64"));
          case "map":
            return new Map(revive(x.v) as [unknown, unknown][]);
          case "set":
            return new Set(revive(x.v) as unknown[]);
        }
        for (const k of Object.keys(x)) x[k] = revive(x[k]);
        return x;
      }
      return revive(JSON.parse(s));
    },
  ];
}
export const knownDate: TextCodec = [
  JSON.stringify,
  (s) => {
    const x = JSON.parse(s);
    for (const row of Array.isArray(x) ? x : [x]) row.when = new Date(row.when);
    return x;
  },
];
export const schema: TextCodec = [
  (rows) =>
    JSON.stringify(
      (rows as { id: number; title: string; active: boolean; when: Date; big: bigint }[]).map(
        ({ id, title, active, when, big }) => [id, title, active, +when, String(big)],
      ),
    ),
  (s) =>
    (JSON.parse(s) as [number, string, boolean, number, string][]).map(([id, title, active, when, big]) => ({
      id,
      title,
      active,
      when: new Date(when),
      big: BigInt(big),
    })),
];
// IDs are tuple indices. All references are arrays, all objects live in the table.
type Entry = ["a" | "s", unknown[]] | ["o" | "m", [string, unknown][]] | ["d", number];
export const graph: TextCodec = [
  (root) => {
    const ids = new Map(),
      table: unknown[] = [];
    function visit(x: unknown): unknown {
      if (!x || typeof x !== "object") return x;
      if (ids.has(x)) return [ids.get(x)];
      const i = table.length;
      ids.set(x, i);
      table.push(null);
      table[i] =
        x instanceof Date
          ? ["d", +x]
          : x instanceof Map
            ? ["m", [...x].map(([k, v]) => [visit(k), visit(v)])]
            : x instanceof Set
              ? ["s", [...x].map(visit)]
              : Array.isArray(x)
                ? ["a", x.map(visit)]
                : ["o", Object.entries(x).map(([k, v]) => [k, visit(v)])];
      return [i];
    }
    return JSON.stringify([visit(root), table]);
  },
  (s) => {
    const [root, table]: [unknown, Entry[]] = JSON.parse(s);
    const values = table.map(([t, v]) =>
      t === "a" ? [] : t === "d" ? new Date(v) : t === "m" ? new Map() : t === "s" ? new Set() : {},
    );
    const get = (v: unknown) => (Array.isArray(v) ? values[v[0]] : v);
    table.forEach(([t, v], i) => {
      const x = values[i];
      if (t === "a" && Array.isArray(x)) x.push(...v.map(get));
      if (t === "m" && x instanceof Map) for (const [k, y] of v) x.set(get(k), get(y));
      if (t === "s" && x instanceof Set) for (const y of v) x.add(get(y));
      if (t === "o")
        for (const [k, y] of v)
          Object.defineProperty(x, k, {
            value: get(y),
            enumerable: true,
            writable: true,
            configurable: true,
          });
    });
    return get(root);
  },
];
export function check(a: unknown, b: unknown) {
  const forward = new Map(),
    reverse = new Map();
  function visit(x: unknown, y: unknown) {
    if (!x || typeof x !== "object") {
      assert(Object.is(x, y));
      return;
    }
    assert(y && typeof y === "object" && Object.getPrototypeOf(x) === Object.getPrototypeOf(y));
    if (forward.has(x)) {
      assert(forward.get(x) === y);
      return;
    }
    assert(!reverse.has(y));
    forward.set(x, y);
    reverse.set(y, x);
    if (x instanceof Date) {
      assert(y instanceof Date && +x === +y);
      return;
    }
    if (Array.isArray(x)) assert(Array.isArray(y) && x.length === y.length);
    if (x instanceof RegExp) {
      assert(
        y instanceof RegExp && x.source === y.source && x.flags === y.flags && x.lastIndex === y.lastIndex,
      );
      return;
    }
    if (ArrayBuffer.isView(x)) {
      assert(ArrayBuffer.isView(y));
      assert(x.byteOffset === y.byteOffset && x.byteLength === y.byteLength);
      visit(x.buffer, y.buffer);
      return;
    }
    if (x instanceof ArrayBuffer) {
      assert(y instanceof ArrayBuffer);
      assert(Buffer.from(x).equals(Buffer.from(y)));
      return;
    }
    if (x instanceof Map || x instanceof Set) {
      assert(y instanceof Map || y instanceof Set);
      visit([...x], [...y]);
      return;
    }
    const keys = Object.keys(x);
    assert(keys.length === Object.keys(y).length);
    for (const k of keys) {
      assert(Object.hasOwn(y, k));
      visit(Reflect.get(x, k), Reflect.get(y, k));
    }
  }
  visit(a, b);
}
