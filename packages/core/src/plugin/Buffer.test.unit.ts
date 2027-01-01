// FILE: packages/core/src/plugin/Buffer.test.unit.ts
import assert from "node:assert/strict";
import { asyncTypeCorpus } from "../impl-v1/async.test-support.ts";

asyncTypeCorpus(
  "Buffer",
  () => Buffer.from([0, 255, 128]),
  async (v) => {
    assert.ok(Buffer.isBuffer(v));
    assert.deepEqual([...v], [0, 255, 128]);
  },
);

import test from "node:test";
import { JSONY, Uint8ArrayPlugin, y4js } from "../index.ts";

test("Buffer pool unrelated bytes never leak", async () => {
  const backing = Buffer.alloc(100, 173);
  const b = backing.subarray(10, 13);
  b.fill(1);
  const text = await JSONY.asyncStringify(b);
  assert.ok(!text.includes("173"));
  const r = y4js(JSON.parse(text)) as Buffer;
  assert.deepEqual([...r], [1, 1, 1]);
  assert.equal(Uint8ArrayPlugin.accepts(b), false);
});
test("Buffer empty materialization", async () =>
  assert.equal((y4js(await JSONY.asyncEnrich(Buffer.alloc(0))) as Buffer).length, 0));
