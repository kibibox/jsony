// FILE: packages/core/src/plugin/TransformStream.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { JSONY, type JSONYAsyncPlugin } from "../index.ts";
import { TransformStreamPlugin } from "./TransformStream.ts";

const make = () => new TransformStream();
test("TransformStream recognized precisely", () => {
  assert.equal(TransformStreamPlugin.accepts(make()), true);
  assert.equal(TransformStreamPlugin.accepts({}), false);
});
for (const shape of ["root", "object", "array", "map", "promise"])
  test(`[adversarial] TransformStream ${shape} requires explicit capability adapter`, async () => {
    const x = make();
    const input =
      shape === "root"
        ? x
        : shape === "object"
          ? { x }
          : shape === "array"
            ? [x]
            : shape === "map"
              ? new Map([["x", x]])
              : Promise.resolve(x);
    await assert.rejects(JSONY.asyncEnrich(input), /capability\/reference adapter/);
  });
test("[adversarial] TransformStream sync cannot serialize authority", () =>
  assert.throws(() => JSONY.enrich(make())));
test("TransformStream application reference policy can replace default", async () => {
  const p: JSONYAsyncPlugin = {
    kind: "async",
    name: "app",
    accepts: TransformStreamPlugin.accepts,
    async toJSONYAsync() {
      return { $m: { type: "reference" }, $v: "app:capability:opaque" };
    },
  };
  try {
    JSONY.document.applyPlugins([p]);
    assert.equal(
      JSON.stringify(await JSONY.asyncEnrich(make())),
      JSON.stringify({ $m: { type: "reference" }, $v: "app:capability:opaque" }),
    );
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
});
