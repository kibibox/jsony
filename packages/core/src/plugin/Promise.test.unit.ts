// FILE: packages/core/src/plugin/Promise.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { deferred } from "../impl-v1/async.test-support.ts";
import { JSONY, json4y, y4js } from "../index.ts";

for (const [name, value] of Object.entries({
  null: null,
  false: false,
  true: true,
  zero: 0,
  negativeZero: -0,
  string: "λ",
  array: [1, 2],
  object: { a: 1 },
  date: new Date(0),
  map: new Map([["x", 1]]),
  canonical: json4y({ x: 3 }),
}))
  test(`Promise materializes ${name}`, async () => {
    const r = await JSONY.asyncEnrich(Promise.resolve(value));
    assert.deepEqual(y4js(r), y4js(await JSONY.asyncEnrich(value)));
  });
for (const shape of [
  "object",
  "array-first",
  "array-middle",
  "array-last",
  "map-value",
  "map-key",
  "set",
  "mutual-objects",
  "mutual-arrays",
  "root-promise",
])
  test(`[graph] Promise ${shape} topology`, async () => {
    let x: any;
    if (shape === "object") {
      x = {};
      x.self = Promise.resolve(x);
    } else if (shape.startsWith("array")) {
      x = [0, 1];
      x.splice(shape === "array-first" ? 0 : shape === "array-middle" ? 1 : 2, 0, Promise.resolve(x));
    } else if (shape === "map-value") {
      x = new Map();
      x.set("self", Promise.resolve(x));
    } else if (shape === "map-key") {
      x = new Map();
      x.set(Promise.resolve(x), "self");
    } else if (shape === "set") {
      x = new Set();
      x.add(Promise.resolve(x));
    } else if (shape === "mutual-objects") {
      x = {};
      x.other = { parent: Promise.resolve(x) };
    } else if (shape === "mutual-arrays") {
      x = [];
      x.push([Promise.resolve(x)]);
    } else {
      const gate = deferred<unknown>();
      x = gate.promise;
      gate.resolve({ parent: x });
    }
    const r: any = y4js(await JSONY.asyncEnrich(x));
    if (shape === "object") assert.equal(r.self, r);
    else if (shape.startsWith("array"))
      assert.equal(
        r.find((v: any) => typeof v === "object"),
        r,
      );
    else if (shape === "map-value") assert.equal(r.get("self"), r);
    else if (shape === "map-key") assert.equal(r.get(r), "self");
    else if (shape === "set") assert.ok(r.has(r));
    else if (shape === "mutual-objects") assert.equal(r.other.parent, r);
    else if (shape === "mutual-arrays") assert.equal(r[0][0], r);
    else assert.equal(r.parent, r);
  });
test("Promise stays pending until deterministic gate", async () => {
  const d = deferred<number>();
  let done = false;
  const p = JSONY.asyncEnrich(d.promise).then((n) => {
    done = true;
    return n;
  });
  await Promise.resolve();
  assert.equal(done, false);
  d.resolve(42);
  assert.equal(y4js(await p), 42);
});
test("[adversarial] Promise rejection identity preserved", async () => {
  const error = new Error("same");
  await assert.rejects(JSONY.asyncEnrich(Promise.reject(error)), (e) => e === error);
});
test("[adversarial] Promise native self-resolution rejection", async () => {
  const d = deferred<unknown>();
  d.resolve(d.promise);
  await assert.rejects(JSONY.asyncEnrich(d.promise), TypeError);
});
test("[adversarial] then getter never read for discovery", async () => {
  let reads = 0;
  const x = {
    // biome-ignore lint/suspicious/noThenProperty: Deliberately attack getter-based thenable discovery.
    get then() {
      reads++;
      throw new Error("getter");
    },
  };
  await assert.rejects(JSONY.asyncEnrich(x));
  assert.equal(reads, 0);
});
test("[adversarial] callable thenable is unsupported", async () => {
  let called = 0;
  await assert.rejects(
    JSONY.asyncEnrich({
      // biome-ignore lint/suspicious/noThenProperty: Deliberately verify thenables are not executed.
      then() {
        called++;
      },
    }),
  );
  assert.equal(called, 0);
});
test("[adversarial] Promise plugin disabled", async () => {
  try {
    JSONY.document.applyPlugins([]);
    await assert.rejects(JSONY.asyncEnrich(Promise.resolve(1)));
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
test("[adversarial] Promise malformed canonical result rejects", async () => {
  await assert.rejects(JSONY.asyncEnrich(Promise.resolve({ $m: { type: "array" }, $a: [1] })));
});
test("[adversarial] Promise sync rejection does not await", () =>
  assert.throws(() => JSONY.enrich(Promise.resolve(1))));
test("repeated Promise resolving primitive has value semantics", async () => {
  const p = Promise.resolve(4);
  const r: any = y4js(await JSONY.asyncEnrich({ p, q: p }));
  assert.equal(r.p, 4);
  assert.equal(r.p, r.q);
});
test("[adversarial] native Promise then accessor is rejected without evaluation", async () => {
  let reads = 0;
  const p = Promise.resolve(1);
  // biome-ignore lint/suspicious/noThenProperty: Test rejection of a native Promise with a shadow then getter.
  Object.defineProperty(p, "then", {
    get() {
      reads++;
      throw new Error("getter");
    },
  });
  await assert.rejects(JSONY.asyncEnrich(p), /custom/);
  assert.equal(reads, 0);
});
