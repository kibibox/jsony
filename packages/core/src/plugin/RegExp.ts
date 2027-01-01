// FILE: packages/core/src/plugin/RegExp.ts
import type { JSONYPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const RegExpPlugin: JSONYPlugin = {
  name: "RegExp",
  semantic: "jsony:js:RegExp:1",
  accepts: (v) => v instanceof RegExp && Object.getPrototypeOf(v) === RegExp.prototype,
  toJSONY(value, context) {
    const v = value as RegExp;
    if (Reflect.ownKeys(v).some((k) => k !== "lastIndex"))
      throw new TypeError("RegExp custom properties unsupported");
    if (!Number.isSafeInteger(v.lastIndex) || v.lastIndex < 0)
      throw new TypeError("invalid RegExp lastIndex");
    return encodeFields(
      "jsony:js:RegExp:1",
      { source: v.source, flags: v.flags, lastIndex: v.lastIndex },
      context,
    );
  },
  create(node, context) {
    fields(node, ["source", "flags", "lastIndex"]);
    const source = read(node, "source", context),
      flags = read(node, "flags", context),
      lastIndex = read(node, "lastIndex", context);
    if (
      typeof source !== "string" ||
      typeof flags !== "string" ||
      typeof lastIndex !== "number" ||
      !Number.isSafeInteger(lastIndex) ||
      lastIndex < 0
    )
      throw new TypeError("invalid RegExp payload");
    const result = new RegExp(source, flags);
    result.lastIndex = lastIndex;
    return result;
  },
};
