// FILE: packages/core/src/plugin/WebAssemblyModule.ts
import type { JSONYAsyncPlugin } from "../contracts/types.ts";
export const WebAssemblyModulePlugin: JSONYAsyncPlugin = {
  kind: "async",
  name: "WebAssemblyModule",
  accepts: (value) =>
    typeof WebAssembly !== "undefined" &&
    value instanceof WebAssembly.Module &&
    Object.getPrototypeOf(value) === WebAssembly.Module.prototype,
  async toJSONYAsync() {
    throw new TypeError("WebAssemblyModule requires an explicit application capability/reference adapter");
  },
};
