// FILE: packages/core/src/plugin/Blob.ts
import type { JSONYAsyncPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const BlobPlugin: JSONYAsyncPlugin = {
  kind: "async",
  name: "Blob",
  semantic: "jsony:js:Blob:1",
  accepts: (value) =>
    typeof Blob !== "undefined" && value instanceof Blob && Object.getPrototypeOf(value) === Blob.prototype,
  async toJSONYAsync(value, context) {
    if (Object.getOwnPropertyNames(value as object).length)
      throw new TypeError("custom properties unsupported");
    const blob = value as Blob;
    return encodeFields(
      "jsony:js:Blob:1",
      { bytes: Array.from(new Uint8Array(await blob.arrayBuffer())), type: blob.type },
      context,
    );
  },
  create(node, context) {
    fields(node, ["bytes", "type"]);
    const values = read(node, "bytes", context),
      type = read(node, "type", context);
    if (
      !Array.isArray(values) ||
      values.some((v) => !Number.isInteger(v) || v < 0 || v > 255) ||
      typeof type !== "string"
    )
      throw new TypeError("invalid Blob payload");
    const bytes = new Uint8Array(values);

    if (typeof Blob === "undefined") throw new TypeError("Blob unavailable");
    return new Blob([bytes], { type });
  },
};
