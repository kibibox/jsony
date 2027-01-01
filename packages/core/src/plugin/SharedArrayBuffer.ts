// FILE: packages/core/src/plugin/SharedArrayBuffer.ts
import type { JSONYPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const SharedArrayBufferPlugin: JSONYPlugin = {
  name: "SharedArrayBuffer",
  semantic: "jsony:js:SharedArrayBuffer:1",
  accepts: (v) =>
    typeof SharedArrayBuffer !== "undefined" &&
    v instanceof SharedArrayBuffer &&
    Object.getPrototypeOf(v) === SharedArrayBuffer.prototype,
  toJSONY(value, context) {
    const v = value as SharedArrayBuffer;
    if (Reflect.ownKeys(v).length || Reflect.get(v, "growable") === true)
      throw new TypeError("SharedArrayBuffer custom or resizable storage unsupported");
    return encodeFields("jsony:js:SharedArrayBuffer:1", { bytes: Array.from(new Uint8Array(v)) }, context);
  },
  create(node, context) {
    fields(node, ["bytes"]);
    const bytes = read(node, "bytes", context);
    if (!Array.isArray(bytes) || bytes.some((v) => !Number.isInteger(v) || v < 0 || v > 255))
      throw new TypeError("invalid SharedArrayBuffer bytes");
    const result = new SharedArrayBuffer(bytes.length);
    new Uint8Array(result).set(bytes);
    return result;
  },
};
