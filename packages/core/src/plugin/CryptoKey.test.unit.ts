// FILE: packages/core/src/plugin/CryptoKey.test.unit.ts
import assert from "node:assert/strict";
import { asyncTypeCorpus } from "../impl-v1/async.test-support.ts";

asyncTypeCorpus(
  "CryptoKey",
  () => crypto.subtle.importKey("raw", new Uint8Array(16).fill(173), { name: "AES-GCM" }, false, ["encrypt"]),
  async (v) => {
    assert.equal(v.kind, "CryptoKey-description");
    assert.equal(v.extractable, false);
    assert.equal(v.algorithm.name, "AES-GCM");
    assert.deepEqual(v.usages, ["encrypt"]);
  },
);

import test from "node:test";
import { JSONY, y4js } from "../index.ts";

for (const extractable of [false, true])
  test(`[adversarial] CryptoKey secret material never exported extractable=${extractable}`, async () => {
    const raw = new Uint8Array(16).fill(173),
      key = await crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, extractable, ["encrypt"]);
    const original = crypto.subtle.exportKey;
    let called = false;
    (crypto.subtle as any).exportKey = () => {
      called = true;
      throw new Error("must not export");
    };
    try {
      const n = await JSONY.asyncEnrich(key),
        text = JSON.stringify(n);
      assert.equal(called, false);
      assert.ok(!text.includes("ra2tra2t"));
      const r: any = y4js(n);
      assert.equal(r.type, "secret");
      assert.equal(r.extractable, extractable);
      assert.equal(r instanceof CryptoKey, false);
      assert.deepEqual(Object.keys(r).sort(), ["algorithm", "extractable", "kind", "type", "usages"]);
    } finally {
      crypto.subtle.exportKey = original;
    }
  });
test("[adversarial] CryptoKey private EC scalar is absent from description", async () => {
  const b64 = (hex: string) => Buffer.from(hex, "hex").toString("base64url");
  const d = b64(`${"00".repeat(31)}01`);
  const key = await crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC",
      crv: "P-256",
      d,
      x: b64("6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296"),
      y: b64("4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5"),
      ext: false,
    },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const text = await JSONY.asyncStringify(key);
  assert.ok(!text.includes(d));
  const r: any = y4js(JSON.parse(text));
  assert.equal(r.type, "private");
  assert.equal(r.extractable, false);
  assert.equal(r instanceof CryptoKey, false);
  assert.equal(Object.hasOwn(r, "d"), false);
});
