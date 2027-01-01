// FILE: packages/core/src/plugin/URL.ts
import type { JSONYPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const URLPlugin: JSONYPlugin = {
  name: "URL",
  semantic: "jsony:js:URL:1",
  accepts: (v) =>
    typeof URL !== "undefined" && v instanceof URL && Object.getPrototypeOf(v) === URL.prototype,
  toJSONY(value, context) {
    const v = value as URL;
    if (Reflect.ownKeys(v).length) throw new TypeError("URL custom properties unsupported");
    return encodeFields("jsony:js:URL:1", { href: v.href }, context);
  },
  create(node, context) {
    fields(node, ["href"]);
    const text = read(node, "href", context);
    if (typeof text !== "string") throw new TypeError("invalid URL text");
    const value = new URL(text);
    if (value.href !== text) throw new TypeError("noncanonical URL text");
    return value;
  },
};
