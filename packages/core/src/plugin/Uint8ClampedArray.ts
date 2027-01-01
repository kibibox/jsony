// FILE: packages/core/src/plugin/Uint8ClampedArray.ts
import type { JSONYPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const Uint8ClampedArrayPlugin: JSONYPlugin = {
  name: "Uint8ClampedArray",
  semantic: "jsony:js:Uint8ClampedArray:1",
  accepts: (v) =>
    typeof Uint8ClampedArray !== "undefined" &&
    v instanceof Uint8ClampedArray &&
    Object.getPrototypeOf(v) === Uint8ClampedArray.prototype,
  toJSONY(value, context) {
    const v = value as Uint8ClampedArray;
    if (
      Reflect.ownKeys(v).some(
        (k) => typeof k !== "string" || !/^(0|[1-9][0-9]*)$/.test(k) || Number(k) >= v.length,
      )
    )
      throw new TypeError("Uint8ClampedArray custom properties unsupported");
    return encodeFields(
      "jsony:js:Uint8ClampedArray:1",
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
      throw new TypeError("invalid Uint8ClampedArray buffer");
    if (
      typeof offset !== "number" ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      typeof length !== "number" ||
      !Number.isSafeInteger(length) ||
      length < 0
    )
      throw new TypeError("invalid Uint8ClampedArray range");
    return new Uint8ClampedArray(buffer, offset, length);
  },
};
