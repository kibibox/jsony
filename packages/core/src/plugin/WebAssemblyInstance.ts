// FILE: packages/core/src/plugin/WebAssemblyInstance.ts
import type { JSONYAsyncPlugin } from "../contracts/types.ts";
export const WebAssemblyInstancePlugin: JSONYAsyncPlugin = {
  kind: "async",
  name: "WebAssemblyInstance",
  accepts: (value) =>
    typeof WebAssembly !== "undefined" &&
    value instanceof WebAssembly.Instance &&
    Object.getPrototypeOf(value) === WebAssembly.Instance.prototype,
  async toJSONYAsync() {
    throw new TypeError("WebAssemblyInstance requires an explicit application capability/reference adapter");
  },
};
