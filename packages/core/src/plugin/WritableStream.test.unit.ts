// FILE: packages/core/src/plugin/WritableStream.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { JSONY, type JSONYAsyncPlugin } from "../index.ts";
import { WritableStreamPlugin } from "./WritableStream.ts";

const make = () => new WritableStream();
test("WritableStream recognized precisely", () => {
  assert.equal(WritableStreamPlugin.accepts(make()), true);
  assert.equal(WritableStreamPlugin.accepts({}), false);
});
for (const shape of ["root", "object", "array", "map", "promise"])
  test(`[adversarial] WritableStream ${shape} requires explicit capability adapter`, async () => {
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
test("[adversarial] WritableStream sync cannot serialize authority", () =>
  assert.throws(() => JSONY.enrich(make())));
test("WritableStream application reference policy can replace default", async () => {
  const p: JSONYAsyncPlugin = {
    kind: "async",
    name: "app",
    accepts: WritableStreamPlugin.accepts,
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
