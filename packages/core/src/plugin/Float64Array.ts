// FILE: packages/core/src/plugin/Float64Array.ts
import type { JSONYPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const Float64ArrayPlugin: JSONYPlugin = {
  name: "Float64Array",
  semantic: "jsony:js:Float64Array:1",
  accepts: (v) =>
    typeof Float64Array !== "undefined" &&
    v instanceof Float64Array &&
    Object.getPrototypeOf(v) === Float64Array.prototype,
  toJSONY(value, context) {
    const v = value as Float64Array;
    if (
      Reflect.ownKeys(v).some(
        (k) => typeof k !== "string" || !/^(0|[1-9][0-9]*)$/.test(k) || Number(k) >= v.length,
      )
    )
      throw new TypeError("Float64Array custom properties unsupported");
    return encodeFields(
      "jsony:js:Float64Array:1",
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
      throw new TypeError("invalid Float64Array buffer");
    if (
      typeof offset !== "number" ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      typeof length !== "number" ||
      !Number.isSafeInteger(length) ||
      length < 0
    )
      throw new TypeError("invalid Float64Array range");
    return new Float64Array(buffer, offset, length);
  },
};
