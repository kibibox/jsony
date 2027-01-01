// FILE: packages/core/src/plugin/ReadableStream.test.unit.ts
import assert from "node:assert/strict";
import { asyncTypeCorpus } from "../impl-v1/async.test-support.ts";

asyncTypeCorpus(
  "ReadableStream",
  () =>
    new ReadableStream({
      start(c) {
        c.enqueue("hi");
        c.enqueue(new Uint8Array([0, 255]));
        c.close();
      },
    }),
  async (v) => {
    const r = v.getReader();
    assert.equal((await r.read()).value, "hi");
    assert.deepEqual((await r.read()).value, new Uint8Array([0, 255]));
    assert.equal((await r.read()).done, true);
    r.releaseLock();
  },
);

import test from "node:test";
import { JSONY, y4js } from "../index.ts";

test("ReadableStream empty closed snapshot", async () => {
  const r = y4js(
    await JSONY.asyncEnrich(
      new ReadableStream({
        start(c) {
          c.close();
        },
      }),
    ),
  ) as ReadableStream;
  assert.equal((await r.getReader().read()).done, true);
});
test("[adversarial] ReadableStream locked rejects without stealing reader", async () => {
  const s = new ReadableStream();
  const r = s.getReader();
  try {
    await assert.rejects(JSONY.asyncEnrich(s), /locked/);
    assert.equal(s.locked, true);
  } finally {
    r.releaseLock();
  }
});
test("[adversarial] ReadableStream error identity and lock release", async () => {
  const e = new Error("stream");
  const s = new ReadableStream({
    start(c) {
      c.error(e);
    },
  });
  await assert.rejects(JSONY.asyncEnrich(s), (x) => x === e);
  assert.equal(s.locked, false);
});
test("[adversarial] ReadableStream unsupported chunk cancels and releases", async () => {
  let cancelled: unknown;
  const s = new ReadableStream({
    start(c) {
      c.enqueue({ secret: 1 });
    },
    cancel(reason) {
      cancelled = reason;
    },
  });
  await assert.rejects(JSONY.asyncEnrich(s), (e) => e === cancelled);
  assert.equal(s.locked, false);
});
test("ReadableStream snapshots remaining chunks after prior read", async () => {
  const s = new ReadableStream({
    start(c) {
      c.enqueue("used");
      c.enqueue("remaining");
      c.close();
    },
  });
  const reader = s.getReader();
  await reader.read();
  reader.releaseLock();
  const r = y4js(await JSONY.asyncEnrich(s)) as ReadableStream;
  assert.equal((await r.getReader().read()).value, "remaining");
});
