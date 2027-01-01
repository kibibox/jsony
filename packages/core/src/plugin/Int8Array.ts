// FILE: packages/core/src/plugin/Int8Array.ts
import type { JSONYPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const Int8ArrayPlugin: JSONYPlugin = {
  name: "Int8Array",
  semantic: "jsony:js:Int8Array:1",
  accepts: (v) =>
    typeof Int8Array !== "undefined" &&
    v instanceof Int8Array &&
    Object.getPrototypeOf(v) === Int8Array.prototype,
  toJSONY(value, context) {
    const v = value as Int8Array;
    if (
      Reflect.ownKeys(v).some(
        (k) => typeof k !== "string" || !/^(0|[1-9][0-9]*)$/.test(k) || Number(k) >= v.length,
      )
    )
      throw new TypeError("Int8Array custom properties unsupported");
    return encodeFields(
      "jsony:js:Int8Array:1",
      { buffer: v.buffer, byteOffset: v.byteOffset, length: v.length },
      context,
    );
  },
  create(node, context) {
    fields(node, ["buffer", "byteOffset", "length"]);
    const buffer = read(node, "buffer", context),
      offset = read(node, "byteOffset", context),
      length = read(node, "length", context);
    if (
      !(buffer instanceof ArrayBuffer) &&
      !(typeof SharedArrayBuffer !== "undefined" && buffer instanceof SharedArrayBuffer)
    )
      throw new TypeError("invalid Int8Array buffer");
    if (
      typeof offset !== "number" ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      typeof length !== "number" ||
      !Number.isSafeInteger(length) ||
      length < 0
    )
      throw new TypeError("invalid Int8Array range");
    return new Int8Array(buffer, offset, length);
  },
};
