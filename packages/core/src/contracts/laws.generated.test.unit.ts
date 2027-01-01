// FILE: packages/core/src/contracts/laws.generated.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { type JSONValue, json4y, normalizeJSONY, y4json } from "../index.ts";

function generator(seed: number, profile: number): () => JSONValue {
  let state = seed >>> 0;
  const random = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state;
  };
  const names = [
    "",
    "__proto__",
    "constructor",
    "prototype",
    "0",
    "01",
    "שלום",
    "é\u0301",
    "😀",
    "a.b[0]",
    "x".repeat(256),
  ];
  const atom = (): JSONValue =>
    profile === 4
      ? `\u0000${names[random() % names.length]}\ud800\u202e`
      : ([null, null, true, false, random() / 17, `\u0000${names[random() % names.length]}\ud800`, ""][
          random() % 7
        ] ?? null);
  function tree(depth: number): JSONValue {
    if (depth === 0 || (profile !== 0 && random() % (profile === 3 ? 2 : 5) === 0)) return atom();
    const width =
      profile === 0 ? 1 : profile === 5 && random() % 4 !== 0 ? 0 : random() % (profile === 1 ? 9 : 4);
    const children = Array.from({ length: width }, () => tree(depth - 1));
    if ((profile === 2 ? depth : random()) % 2 === 0) return children;
    return Object.fromEntries(children.map((value, i) => [`${names[random() % names.length]}:${i}`, value]));
  }
  return () => tree(profile === 0 ? 24 + (random() % 57) : profile === 1 ? 3 : 6);
}
for (const [profile, name] of [
  "deep",
  "wide",
  "alternating",
  "primitive-heavy",
  "unicode",
  "empty-heavy",
].entries()) {
  test(`generated JSON laws: ${name}, 1000 reproducible trees`, () => {
    for (let index = 0; index < 1000; index++) {
      const seed = (0x9e3779b9 ^ Math.imul(index + 1, 997) ^ profile) >>> 0;
      const input = generator(seed, profile)();
      const label = `profile=${name} seed=${seed} index=${index} path=$`;
      try {
        const document = json4y(input);
        assert.deepEqual(y4json(document), input, label);
        assert.deepEqual(y4json(json4y(y4json(document))), input, label);
        assert.equal(normalizeJSONY(normalizeJSONY(document)), document, label);
      } catch (error) {
        throw new Error(label, { cause: error });
      }
    }
  });
}
