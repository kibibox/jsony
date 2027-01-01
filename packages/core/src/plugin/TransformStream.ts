// FILE: packages/core/src/plugin/TransformStream.ts
import type { JSONYAsyncPlugin } from "../contracts/types.ts";
export const TransformStreamPlugin: JSONYAsyncPlugin = {
  kind: "async",
  name: "TransformStream",
  accepts: (value) =>
    typeof TransformStream !== "undefined" &&
    value instanceof TransformStream &&
    Object.getPrototypeOf(value) === TransformStream.prototype,
  async toJSONYAsync() {
    throw new TypeError("TransformStream requires an explicit application capability/reference adapter");
  },
};
