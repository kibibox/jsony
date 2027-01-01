// FILE: packages/core/src/plugin/Request.test.unit.ts
import assert from "node:assert/strict";
import { asyncTypeCorpus } from "../impl-v1/async.test-support.ts";

asyncTypeCorpus(
  "Request",
  () => new Request("https://example.test/λ", { method: "POST", body: "hello", headers: { "x-test": "a" } }),
  async (v) => {
    assert.ok(v instanceof Request);
    assert.equal(v.method, "POST");
    assert.equal(v.headers.get("x-test"), "a");
    assert.equal(await v.text(), "hello");
  },
);

import test from "node:test";
import { JSONY, y4js } from "../index.ts";

test("Request clone leaves original body unread", async () => {
  const q = new Request("https://example.test", { method: "POST", body: "secret" });
  await JSONY.asyncEnrich(q);
  assert.equal(q.bodyUsed, false);
  assert.equal(await q.text(), "secret");
});
test("Request GET no body", async () => {
  const q = y4js(await JSONY.asyncEnrich(new Request("https://example.test"))) as Request;
  assert.equal(q.method, "GET");
  assert.equal(q.body, null);
});
test("[adversarial] Request consumed body rejects", async () => {
  const q = new Request("https://example.test", { method: "POST", body: "x" });
  await q.text();
  await assert.rejects(JSONY.asyncEnrich(q), /body/);
});
test("[adversarial] Request locked body rejects", async () => {
  const q = new Request("https://example.test", { method: "POST", body: "x" });
  const r = q.body!.getReader();
  try {
    await assert.rejects(JSONY.asyncEnrich(q), /body/);
  } finally {
    r.releaseLock();
  }
});
test("[adversarial] Request errored body propagates standard abort failure", async () => {
  const reason = new DOMException("aborted", "AbortError");
  const body = new ReadableStream({
    start(c) {
      c.error(reason);
    },
  });
  const q = new Request("https://example.test", { method: "POST", body, duplex: "half" } as RequestInit);
  await assert.rejects(JSONY.asyncEnrich(q), (e) => (e as Error).name === "AbortError");
});
