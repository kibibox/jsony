// FILE: packages/core/src/plugin/Buffer.ts
import type { JSONYAsyncPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";

type BufferHost = {
  prototype: object;
  isBuffer(value: unknown): boolean;
  from(buffer: ArrayBuffer, offset: number, length: number): Uint8Array;
};
function host(): BufferHost | undefined {
  return (globalThis as unknown as { Buffer?: BufferHost }).Buffer;
}
export const BufferPlugin: JSONYAsyncPlugin = {
  kind: "async",
  name: "Buffer",
  semantic: "jsony:js:Buffer:1",
  accepts: (value) => !!host()?.isBuffer(value) && Object.getPrototypeOf(value) === host()?.prototype,
  async toJSONYAsync(value, context) {
    const b = value as Uint8Array;
    if (
      Object.getOwnPropertyNames(b).some((key) => !/^(0|[1-9][0-9]*)$/.test(key) || Number(key) >= b.length)
    )
      throw new TypeError("Buffer custom properties unsupported");
    // Do not serialize unrelated bytes in a pooled backing allocation.
    return encodeFields("jsony:js:Buffer:1", { bytes: Array.from(b) }, context);
  },
  create(node, context) {
    fields(node, ["bytes"]);
    const bytes = read(node, "bytes", context);
    if (!Array.isArray(bytes) || bytes.some((v) => !Number.isInteger(v) || v < 0 || v > 255))
      throw new TypeError("invalid Buffer bytes");
    const runtime = host();
    if (!runtime) throw new TypeError("Buffer unavailable");
    const copy = new Uint8Array(bytes);
    return runtime.from(copy.buffer, 0, copy.length);
  },
};
