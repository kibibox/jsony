// FILE: packages/core/src/plugin/Response.test.unit.ts
import assert from "node:assert/strict";
import { asyncTypeCorpus } from "../impl-v1/async.test-support.ts";

asyncTypeCorpus(
  "Response",
  () => new Response("hello", { status: 201, statusText: "Created", headers: { "x-test": "a" } }),
  async (v) => {
    assert.ok(v instanceof Response);
    assert.equal(v.status, 201);
    assert.equal(v.statusText, "Created");
    assert.equal(await v.text(), "hello");
  },
);

import test from "node:test";
import { JSONY, y4js } from "../index.ts";

test("Response clone leaves original body unread", async () => {
  const q = new Response("x");
  await JSONY.asyncEnrich(q);
  assert.equal(q.bodyUsed, false);
  assert.equal(await q.text(), "x");
});
test("Response null body and status 204", async () => {
  const q = y4js(await JSONY.asyncEnrich(new Response(null, { status: 204 }))) as Response;
  assert.equal(q.status, 204);
  assert.equal(q.body, null);
});
test("[adversarial] Response consumed body rejects", async () => {
  const q = new Response("x");
  await q.text();
  await assert.rejects(JSONY.asyncEnrich(q), /body/);
});
test("[adversarial] Response error status explicitly unsupported", async () => {
  await assert.rejects(JSONY.asyncEnrich(Response.error()), /status/);
});
