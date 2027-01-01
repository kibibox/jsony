// FILE: packages/core/src/plugin/Int32Array.ts
import type { JSONYPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const Int32ArrayPlugin: JSONYPlugin = {
  name: "Int32Array",
  semantic: "jsony:js:Int32Array:1",
  accepts: (v) =>
    typeof Int32Array !== "undefined" &&
    v instanceof Int32Array &&
    Object.getPrototypeOf(v) === Int32Array.prototype,
  toJSONY(value, context) {
    const v = value as Int32Array;
    if (
      Reflect.ownKeys(v).some(
        (k) => typeof k !== "string" || !/^(0|[1-9][0-9]*)$/.test(k) || Number(k) >= v.length,
      )
    )
      throw new TypeError("Int32Array custom properties unsupported");
    return encodeFields(
      "jsony:js:Int32Array:1",
      {
        buffer: v.buffer,
        byteOffset: v.byteOffset,
        length: v.length,
        byteOrder: new Uint8Array(new Uint16Array([1]).buffer)[0] === 1 ? "little" : "big",
      },
      context,
    );
  },
  create(node, context) {
    fields(node, ["buffer", "byteOffset", "length", "byteOrder"]);
    const byteOrder = read(node, "byteOrder", context);
    if (byteOrder !== (new Uint8Array(new Uint16Array([1]).buffer)[0] === 1 ? "little" : "big"))
      throw new TypeError("incompatible native byte order");
    const buffer = read(node, "buffer", context),
      offset = read(node, "byteOffset", context),
      length = read(node, "length", context);
    if (
      !(buffer instanceof ArrayBuffer) &&
      !(typeof SharedArrayBuffer !== "undefined" && buffer instanceof SharedArrayBuffer)
    )
      throw new TypeError("invalid Int32Array buffer");
    if (
      typeof offset !== "number" ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      typeof length !== "number" ||
      !Number.isSafeInteger(length) ||
      length < 0
    )
      throw new TypeError("invalid Int32Array range");
    return new Int32Array(buffer, offset, length);
  },
};
