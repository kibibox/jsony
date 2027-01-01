// FILE: packages/core/src/plugin/WebAssemblyMemory.test.unit.ts
import assert from "node:assert/strict";
import { asyncTypeCorpus } from "../impl-v1/async.test-support.ts";

asyncTypeCorpus(
  "WebAssemblyMemory",
  () => new WebAssembly.Memory({ initial: 0 }),
  async (v) => {
    assert.equal(v.kind, "WebAssemblyMemory-snapshot");
    assert.equal(v.buffer.byteLength, 0);
    assert.equal(v.shared, false);
  },
);

import test from "node:test";
import { JSONY, y4js } from "../index.ts";

test("WebAssembly Memory growth snapshot does not imply live memory", async () => {
  const m = new WebAssembly.Memory({ initial: 0, maximum: 1 });
  const before = y4js(await JSONY.asyncEnrich(m));
  assert(before && typeof before === "object" && "buffer" in before && before.buffer instanceof ArrayBuffer);
  m.grow(1);
  new Uint8Array(m.buffer)[42] = 173;
  const after = y4js(await JSONY.asyncEnrich(m));
  assert(after && typeof after === "object" && "buffer" in after && after.buffer instanceof ArrayBuffer);
  assert.equal(before.buffer.byteLength, 0);
  assert.equal(after.buffer.byteLength, 65536);
  assert.equal(new Uint8Array(after.buffer)[42], 173);
  assert.notEqual(after.buffer, m.buffer);
  assert.equal(after instanceof WebAssembly.Memory, false);
});
test("WebAssembly shared Memory descriptor distinguishes sharing", async () => {
  const m = new WebAssembly.Memory({ initial: 0, maximum: 1, shared: true });
  const r = y4js(await JSONY.asyncEnrich(m));
  assert(r && typeof r === "object" && "buffer" in r && "shared" in r);
  assert.equal(r.shared, true);
  assert.ok(r.buffer instanceof SharedArrayBuffer);
  assert.notEqual(r.buffer, m.buffer);
});
