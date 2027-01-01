// FILE: packages/core/scripts/benchmark.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { benchmark } from "./benchmark.ts";

test("benchmark reports comparisons and unsupported operations without timing gates", () => {
  const rows = benchmark(1);
  assert.ok(rows.some((r) => r.case === "cycle" && r.operation === "JSON.stringify" && r.unsupported));
  assert.ok(rows.some((r) => r.case === "cycle" && r.operation === "JSONY.document.stringify" && r.bytes));
  assert.ok(rows.some((r) => r.operation === "js4y kernel-only"));
});
test("benchmark rejects meaningless iteration counts", () => {
  for (const n of [0, -1, NaN, 1.5]) assert.throws(() => benchmark(n), TypeError);
});
