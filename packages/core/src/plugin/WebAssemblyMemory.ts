// FILE: packages/core/src/plugin/WebAssemblyMemory.ts
import type { JSONYAsyncPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const WebAssemblyMemoryPlugin: JSONYAsyncPlugin = {
  kind: "async",
  name: "WebAssemblyMemory",
  semantic: "jsony:js:WebAssemblyMemory-snapshot:1",
  accepts: (value) =>
    typeof WebAssembly !== "undefined" &&
    value instanceof WebAssembly.Memory &&
    Object.getPrototypeOf(value) === WebAssembly.Memory.prototype,
  async toJSONYAsync(value, context) {
    if (Object.getOwnPropertyNames(value as object).length)
      throw new TypeError("custom properties unsupported");
    const buffer = (value as WebAssembly.Memory).buffer;
    return encodeFields(
      "jsony:js:WebAssemblyMemory-snapshot:1",
      {
        buffer: buffer.slice(0),
        shared: typeof SharedArrayBuffer !== "undefined" && buffer instanceof SharedArrayBuffer,
      },
      context,
    );
  },
  create(node, context) {
    fields(node, ["buffer", "shared"]);
    const buffer = read(node, "buffer", context),
      shared = read(node, "shared", context);
    if (
      !(
        buffer instanceof ArrayBuffer ||
        (typeof SharedArrayBuffer !== "undefined" && buffer instanceof SharedArrayBuffer)
      ) ||
      typeof shared !== "boolean" ||
      shared !== (typeof SharedArrayBuffer !== "undefined" && buffer instanceof SharedArrayBuffer)
    )
      throw new TypeError("invalid memory snapshot");
    return Object.freeze({ kind: "WebAssemblyMemory-snapshot", buffer, shared });
  },
};
