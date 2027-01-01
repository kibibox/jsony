// FILE: packages/core/src/plugin/WeakSet.ts
import type { JSONYAsyncPlugin } from "../contracts/types.ts";
export const WeakSetPlugin: JSONYAsyncPlugin = {
  kind: "async",
  name: "WeakSet",
  accepts: (value) =>
    typeof WeakSet !== "undefined" &&
    value instanceof WeakSet &&
    Object.getPrototypeOf(value) === WeakSet.prototype,
  async toJSONYAsync() {
    throw new TypeError("WeakSet requires an explicit application capability/reference adapter");
  },
};
