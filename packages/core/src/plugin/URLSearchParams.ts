// FILE: packages/core/src/plugin/URLSearchParams.ts
import type { JSONYPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const URLSearchParamsPlugin: JSONYPlugin = {
  name: "URLSearchParams",
  semantic: "jsony:js:URLSearchParams:1",
  accepts: (v) =>
    typeof URLSearchParams !== "undefined" &&
    v instanceof URLSearchParams &&
    Object.getPrototypeOf(v) === URLSearchParams.prototype,
  toJSONY(value, context) {
    const v = value as URLSearchParams;
    if (Reflect.ownKeys(v).length) throw new TypeError("URLSearchParams custom properties unsupported");
    return encodeFields("jsony:js:URLSearchParams:1", { query: v.toString() }, context);
  },
  create(node, context) {
    fields(node, ["query"]);
    const text = read(node, "query", context);
    if (typeof text !== "string") throw new TypeError("invalid URLSearchParams text");
    const value = new URLSearchParams(text);
    if (value.toString() !== text) throw new TypeError("noncanonical URLSearchParams text");
    return value;
  },
};
