// FILE: packages/core/src/plugin/DataView.ts
import type { JSONYPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const DataViewPlugin: JSONYPlugin = {
  name: "DataView",
  semantic: "jsony:js:DataView:1",
  accepts: (v) =>
    typeof DataView !== "undefined" &&
    v instanceof DataView &&
    Object.getPrototypeOf(v) === DataView.prototype,
  toJSONY(value, context) {
    const v = value as DataView;
    if (Reflect.ownKeys(v).length > 0) throw new TypeError("DataView custom properties unsupported");
    return encodeFields(
      "jsony:js:DataView:1",
      { buffer: v.buffer, byteOffset: v.byteOffset, byteLength: v.byteLength },
      context,
    );
  },
  create(node, context) {
    fields(node, ["buffer", "byteOffset", "byteLength"]);
    const buffer = read(node, "buffer", context),
      offset = read(node, "byteOffset", context),
      length = read(node, "byteLength", context);
    if (
      !(buffer instanceof ArrayBuffer) &&
      !(typeof SharedArrayBuffer !== "undefined" && buffer instanceof SharedArrayBuffer)
    )
      throw new TypeError("invalid DataView buffer");
    if (
      typeof offset !== "number" ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      typeof length !== "number" ||
      !Number.isSafeInteger(length) ||
      length < 0
    )
      throw new TypeError("invalid DataView range");
    return new DataView(buffer, offset, length);
  },
};
