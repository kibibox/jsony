// FILE: packages/core/src/plugin/WritableStream.ts
import type { JSONYAsyncPlugin } from "../contracts/types.ts";
export const WritableStreamPlugin: JSONYAsyncPlugin = {
  kind: "async",
  name: "WritableStream",
  accepts: (value) =>
    typeof WritableStream !== "undefined" &&
    value instanceof WritableStream &&
    Object.getPrototypeOf(value) === WritableStream.prototype,
  async toJSONYAsync() {
    throw new TypeError("WritableStream requires an explicit application capability/reference adapter");
  },
};
