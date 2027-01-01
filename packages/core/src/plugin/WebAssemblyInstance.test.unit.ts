// FILE: packages/core/src/plugin/WebAssemblyInstance.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { JSONY, type JSONYAsyncPlugin } from "../index.ts";
import { WebAssemblyInstancePlugin } from "./WebAssemblyInstance.ts";

const make = () =>
  new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])));
test("WebAssemblyInstance recognized precisely", () => {
  assert.equal(WebAssemblyInstancePlugin.accepts(make()), true);
  assert.equal(WebAssemblyInstancePlugin.accepts({}), false);
});
for (const shape of ["root", "object", "array", "map", "promise"])
  test(`[adversarial] WebAssemblyInstance ${shape} requires explicit capability adapter`, async () => {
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
test("[adversarial] WebAssemblyInstance sync cannot serialize authority", () =>
  assert.throws(() => JSONY.enrich(make())));
test("WebAssemblyInstance application reference policy can replace default", async () => {
  const p: JSONYAsyncPlugin = {
    kind: "async",
    name: "app",
    accepts: WebAssemblyInstancePlugin.accepts,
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
