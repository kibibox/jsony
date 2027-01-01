// FILE: packages/core/scripts/benchmark.ts
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { JSONY, type JSONValue, type JSONYNode, js4y, json4y, y4js, y4json } from "../src/index.ts";
export interface Measurement {
  case: string;
  operation: string;
  iterations: number;
  coldMs?: number;
  warmMs?: number;
  opsPerSecond?: number;
  bytes?: number;
  nativeRatio?: number;
  unsupported?: string;
  kernelRatio?: number;
}
export function benchmark(iterations = 30): Measurement[] {
  if (!Number.isInteger(iterations) || iterations < 1)
    throw new TypeError("positive iteration count required");
  const shared: { n: number; self?: unknown } = { n: 1 };
  shared.self = shared;
  const items = Array.from({ length: 100 }, (_, i) => ({ name: `name-${i}`, age: i }));
  const cases: Record<string, unknown> = {
    primitive: 42,
    small: { a: 1, b: "x" },
    medium: items.slice(0, 20),
    large: Array.from({ length: 1000 }, (_, i) => ({ i, text: "x".repeat(20), nested: [i, null, true] })),
    array: Array.from({ length: 200 }, (_, i) => i),
    cycle: shared,
    shared: (() => {
      const leaf = { n: 1 };
      return { a: leaf, b: leaf };
    })(),
    date: new Date(0),
    map: new Map([["a", 1]]),
    typed: new Uint16Array([1, 2, 65535]),
    reference: { $m: { type: "reference" }, $v: "memory:opaque" },
    explicit: json4y(items),
  };
  const rows: Measurement[] = [];
  for (const [name, value] of Object.entries(cases)) {
    let native: string | undefined, canonical: string | undefined, node: JSONYNode | undefined;
    try {
      native = JSON.stringify(value);
    } catch {}
    try {
      node = JSONY.enrich(value);
      canonical = JSONY.document.stringify(node);
    } catch {}
    const operations: Record<string, () => unknown> = {
      "JSON.stringify": () => JSON.stringify(value),
      "JSON.parse": () => JSON.parse(native ?? "invalid"),
      "JSONY.document.stringify": () => JSONY.document.stringify(value),
      "JSONY.document.parse": () => JSONY.document.parse(canonical ?? "invalid"),
      "JSONY.enrich": () => JSONY.enrich(value),
      "JSONY.plain": () => JSONY.plain(value),
      "JSONY.simplify": () => JSONY.simplify(value),
      json4y: () => json4y(value as JSONValue),
      y4json: () => y4json(node as JSONYNode),
      js4y: () => js4y(value),
      "js4y kernel-only": () => js4y(value, { plugins: [] }),
      y4js: () => y4js(node as JSONYNode),
    };
    for (const [operation, run] of Object.entries(operations)) {
      const row: Measurement = { case: name, operation, iterations };
      try {
        const start = performance.now(),
          result = run();
        row.coldMs = performance.now() - start;
        const warm = performance.now();
        for (let i = 0; i < iterations; i++) run();
        row.warmMs = performance.now() - warm;
        row.opsPerSecond = (iterations * 1000) / row.warmMs;
        if (typeof result === "string") row.bytes = Buffer.byteLength(result);
      } catch (error) {
        row.unsupported = error instanceof Error ? error.message : String(error);
      }
      rows.push(row);
    }
    const baseline = rows.find((r) => r.case === name && r.operation === "JSON.stringify")?.warmMs;
    if (baseline)
      for (const row of rows.filter((r) => r.case === name))
        if (row.warmMs !== undefined) row.nativeRatio = row.warmMs / baseline;
  }
  class Unsupported {}
  const dispatch: Measurement[] = [];
  for (const kernel of [false, true]) {
    const run = () => {
      try {
        js4y(new Unsupported(), kernel ? { plugins: [] } : {});
        throw new Error("unexpected support");
      } catch (error) {
        if (!(error instanceof TypeError)) throw error;
      }
    };
    const start = performance.now();
    run();
    const coldMs = performance.now() - start;
    const warm = performance.now();
    for (let i = 0; i < iterations * 10; i++) run();
    const warmMs = performance.now() - warm;
    dispatch.push({
      case: "unsupportedDispatch",
      operation: kernel ? "kernel-only" : "28 defaults",
      iterations: iterations * 10,
      coldMs,
      warmMs,
      opsPerSecond: (iterations * 10 * 1000) / warmMs,
    });
  }
  const kernelTime = dispatch[1]?.warmMs;
  if (kernelTime) for (const row of dispatch) row.kernelRatio = (row.warmMs ?? 0) / kernelTime;
  rows.push(...dispatch);
  return rows;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(benchmark(), null, 2));
