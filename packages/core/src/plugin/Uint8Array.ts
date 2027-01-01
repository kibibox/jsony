// FILE: packages/core/src/plugin/Uint8Array.ts
import type { JSONYPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const Uint8ArrayPlugin: JSONYPlugin = {
  name: "Uint8Array",
  semantic: "jsony:js:Uint8Array:1",
  accepts: (v) =>
    typeof Uint8Array !== "undefined" &&
    v instanceof Uint8Array &&
    Object.getPrototypeOf(v) === Uint8Array.prototype,
  toJSONY(value, context) {
    const v = value as Uint8Array;
    if (
      Reflect.ownKeys(v).some(
        (k) => typeof k !== "string" || !/^(0|[1-9][0-9]*)$/.test(k) || Number(k) >= v.length,
      )
    )
      throw new TypeError("Uint8Array custom properties unsupported");
    return encodeFields(
      "jsony:js:Uint8Array:1",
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
      throw new TypeError("invalid Uint8Array buffer");
    if (
      typeof offset !== "number" ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      typeof length !== "number" ||
      !Number.isSafeInteger(length) ||
      length < 0
    )
      throw new TypeError("invalid Uint8Array range");
    return new Uint8Array(buffer, offset, length);
  },
};
