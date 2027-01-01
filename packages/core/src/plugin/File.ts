// FILE: packages/core/src/plugin/File.ts
import type { JSONYAsyncPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const FilePlugin: JSONYAsyncPlugin = {
  kind: "async",
  name: "File",
  semantic: "jsony:js:File:1",
  accepts: (value) =>
    typeof File !== "undefined" && value instanceof File && Object.getPrototypeOf(value) === File.prototype,
  async toJSONYAsync(value, context) {
    if (Object.getOwnPropertyNames(value as object).length)
      throw new TypeError("custom properties unsupported");
    const blob = value as File;
    return encodeFields(
      "jsony:js:File:1",
      {
        bytes: Array.from(new Uint8Array(await blob.arrayBuffer())),
        type: blob.type,
        name: (value as File).name,
        lastModified: (value as File).lastModified,
      },
      context,
    );
  },
  create(node, context) {
    fields(node, ["bytes", "type", "name", "lastModified"]);
    const values = read(node, "bytes", context),
      type = read(node, "type", context);
    if (
      !Array.isArray(values) ||
      values.some((v) => !Number.isInteger(v) || v < 0 || v > 255) ||
      typeof type !== "string"
    )
      throw new TypeError("invalid File payload");
    const bytes = new Uint8Array(values);
    const name = read(node, "name", context),
      lastModified = read(node, "lastModified", context);
    if (typeof name !== "string" || typeof lastModified !== "number" || !Number.isSafeInteger(lastModified))
      throw new TypeError("invalid File metadata");
    if (typeof File === "undefined") throw new TypeError("File unavailable");
    return new File([bytes], name, { type, lastModified });
  },
};
