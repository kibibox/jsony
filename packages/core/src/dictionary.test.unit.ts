// FILE: packages/core/src/dictionary.test.unit.ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  dictionary,
  dictionaries,
  importDictionary,
  trainDictionary,
  analyzeProperties,
} from "./dictionary.ts";
test("portable SHA-256 vectors and immutable manifests", async () => {
  assert.equal(
    (await dictionary([])).fingerprint,
    "7722d3cc76bc8145b485f09f18057ebde9aaef3e6120765ff915c026a862756c",
  );
  const keys = ["id", "name", "λ", ""],
    d = await dictionary(keys);
  keys.reverse();
  assert.equal(d.name(0), "id");
  assert.equal(d.id("λ"), 2);
  assert.equal(d.fingerprint, "00ea569a1e976b078e46d128c20cb45f40274288f8260aea1cefcfe44ee631a0");
  const restored = await importDictionary(JSON.parse(JSON.stringify(d.manifest())));
  assert.deepEqual(restored.manifest(), d.manifest());
  const next = await d.successor(["é", "é"]);
  assert.equal(next.name(2), "λ");
  assert.notEqual(next.fingerprint, d.fingerprint);
  assert.equal(next.id("é"), 5);
  const registry = dictionaries([d, next]);
  assert.equal(registry.resolve(d.fingerprint), d);
  assert.throws(() => registry.resolve("0".repeat(64)), { code: "JSONY_DICTIONARY_NOT_FOUND" });
  assert(Object.isFrozen(d.properties));
  assert(Object.isFrozen(d));
  for (const id of [-1, 4, 1.5, NaN, Infinity])
    assert.throws(() => d.name(id), { code: "JSONY_DICTIONARY_INVALID_IDENTIFIER" });
});
test("malformed and altered manifests", async () => {
  const m = (await dictionary(["a", "b"])).manifest();
  for (const x of [
    { ...m, revision: 2 },
    { ...m, properties: ["b", "a"] },
    { ...m, properties: ["a"] },
    { ...m, fingerprint: "f".repeat(64) },
  ])
    await assert.rejects(importDictionary(x), { code: "JSONY_DICTIONARY_FINGERPRINT_MISMATCH" });
  await assert.rejects(importDictionary({ ...m, format: 2 }), {
    code: "JSONY_DICTIONARY_VERSION_UNSUPPORTED",
  });
  for (const x of [
    null,
    {},
    { ...m, properties: ["a", "a"] },
    { ...m, other: true },
    { ...m, revision: -1 },
    { ...m, properties: ["\ud800"] },
  ])
    await assert.rejects(importDictionary(x));
  for (const x of [Array(65537), ["a".repeat(65536)], Array(1)]) await assert.rejects(dictionary(x));
});
test("training counts names, ignores values and skips cycles", async () => {
  const row = { z: 3, item: { largeName: "secret" }, a: 0 };
  const data = [row, row, { z: 4 }];
  const stats = analyzeProperties(data);
  assert.equal(stats.occurrences, 9);
  assert.equal(stats.entries.length, 4);
  for (const policy of ["savings", "frequency", "alphabetical"] as const) {
    const { dictionary: d } = await trainDictionary(data, { policy, limit: 2 });
    assert.equal(d.size, 2);
    assert.equal(d.name(0), policy === "frequency" ? "z" : policy === "savings" ? "largeName" : "a");
    assert.equal(d.id("secret"), undefined);
    const { dictionary: updated } = await trainDictionary(data, { previous: d });
    assert.deepEqual(updated.properties.slice(0, 2), d.properties);
  }
  const x: unknown[] = [];
  x.push(x);
  assert.equal(analyzeProperties([x]).occurrences, 0);
});
