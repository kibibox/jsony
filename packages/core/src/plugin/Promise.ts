// FILE: packages/core/src/plugin/Promise.ts
import type { JSONYAsyncPlugin } from "../contracts/types.ts";
export const PromisePlugin: JSONYAsyncPlugin = {
  kind: "async",
  name: "Promise",
  accepts: (value) => value instanceof Promise && Object.getPrototypeOf(value) === Promise.prototype,
  async materialize(value) {
    if (Object.getOwnPropertyNames(value as object).length)
      throw new TypeError("Promise custom properties unsupported");
    return { value: await (value as Promise<unknown>) };
  },
};
