// FILE: packages/core/scripts/benchmark-async.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { JSONY } from "../src/index.ts";
import { benchmarkAsync } from "./benchmark-async.ts";

test("async benchmark reports real operations and restores defaults without timing gates", async () => {
  const rows = await benchmarkAsync(1);
  assert.equal(rows.length, 16);
  for (const r of rows) {
    assert.ok(Number.isFinite(r.coldMs));
    assert.ok(Number.isFinite(r.warmMs));
    assert.ok(r.bytes > 0);
  }
  assert.ok(rows.some((r) => r.name === "fake-externalization"));
  assert.ok(JSONY.enrich(new Date()).$m);
});
