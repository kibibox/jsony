// FILE: packages/core/src/plugin/ArrayBuffer.ts
import type { JSONYPlugin } from "../contracts/types.ts";
import { byteList, encodeFields, fields, read, validBytes } from "./support.ts";
export const ArrayBufferPlugin: JSONYPlugin = {
  name: "ArrayBuffer",
  semantic: "jsony:js:ArrayBuffer:1",
  accepts: (v) =>
    typeof ArrayBuffer !== "undefined" &&
    v instanceof ArrayBuffer &&
    Object.getPrototypeOf(v) === ArrayBuffer.prototype,
  toJSONY(value, context) {
    const v = value as ArrayBuffer;
    if (Reflect.ownKeys(v).length || Reflect.get(v, "resizable") === true)
      throw new TypeError("ArrayBuffer custom or resizable storage unsupported");
    return encodeFields("jsony:js:ArrayBuffer:1", { bytes: byteList(v) }, context);
  },
  create(node, context) {
    fields(node, ["bytes"]);
    const bytes = read(node, "bytes", context);
    if (!validBytes(bytes)) throw new TypeError("invalid ArrayBuffer bytes");
    const result = new ArrayBuffer(bytes.length);
    new Uint8Array(result).set(bytes);
    return result;
  },
};
