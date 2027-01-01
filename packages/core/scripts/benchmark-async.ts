// FILE: packages/core/scripts/benchmark-async.ts
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { JSONY, type JSONYAsyncPlugin } from "../src/index.ts";
export async function benchmarkAsync(iterations = 30) {
  const rows: {
    name: string;
    operation: string;
    coldMs: number;
    warmMs: number;
    opsPerSecond: number;
    bytes: number;
  }[] = [];
  const cases: [string, () => unknown][] = [
    ["small-json", () => ({ name: "John", n: 42, tags: ["x", "y"] })],
    ["Promise", () => Promise.resolve({ name: "John", n: 42 })],
    ["Blob", () => new Blob(["λ".repeat(512)])],
    [
      "ReadableStream",
      () =>
        new ReadableStream({
          start(c) {
            c.enqueue("x".repeat(1024));
            c.close();
          },
        }),
    ],
    ["Request", () => new Request("https://example.test", { method: "POST", body: "x".repeat(1024) })],
    ["Response", () => new Response("x".repeat(1024))],
  ];
  class Payload {}
  const store = new Map<string, string>();
  const offload: JSONYAsyncPlugin = {
    kind: "async",
    name: "benchmark-offload",
    accepts: (v) => v instanceof Payload,
    async toJSONYAsync() {
      store.set("memory:payload", "x".repeat(16384));
      return { $m: { type: "reference" }, $v: "memory:payload" };
    },
  };
  try {
    JSONY.document.applyPlugins([...JSONY.document.defaultPlugins, offload]);
    cases.push(["fake-externalization", () => new Payload()]);
    for (const [name, make] of cases) {
      const operations: [string, (v: unknown) => unknown][] = [
        ["asyncEnrich", JSONY.asyncEnrich],
        ["asyncStringify", JSONY.asyncStringify],
      ];
      if (name === "small-json")
        operations.unshift(["enrich", JSONY.enrich], ["stringify", JSONY.document.stringify]);
      for (const [operation, run] of operations) {
        let start = performance.now();
        const result = await run(make());
        const coldMs = performance.now() - start;
        start = performance.now();
        for (let i = 0; i < iterations; i++) await run(make());
        const warmMs = performance.now() - start;
        rows.push({
          name,
          operation,
          coldMs,
          warmMs,
          opsPerSecond: (iterations * 1000) / warmMs,
          bytes: Buffer.byteLength(typeof result === "string" ? result : JSON.stringify(result)),
        });
      }
    }
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
  return rows;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(await benchmarkAsync(), null, 2));
