// FILE: packages/core/src/plugin/WeakMap.ts
import type { JSONYAsyncPlugin } from "../contracts/types.ts";
export const WeakMapPlugin: JSONYAsyncPlugin = {
  kind: "async",
  name: "WeakMap",
  accepts: (value) =>
    typeof WeakMap !== "undefined" &&
    value instanceof WeakMap &&
    Object.getPrototypeOf(value) === WeakMap.prototype,
  async toJSONYAsync() {
    throw new TypeError("WeakMap requires an explicit application capability/reference adapter");
  },
};
