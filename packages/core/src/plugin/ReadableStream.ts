// FILE: packages/core/src/plugin/ReadableStream.ts
import type { JSONYAsyncPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const ReadableStreamPlugin: JSONYAsyncPlugin = {
  kind: "async",
  name: "ReadableStream",
  semantic: "jsony:js:ReadableStream:1",
  accepts: (value) =>
    typeof ReadableStream !== "undefined" &&
    value instanceof ReadableStream &&
    Object.getPrototypeOf(value) === ReadableStream.prototype,
  async toJSONYAsync(value, context) {
    if (Object.getOwnPropertyNames(value as object).length)
      throw new TypeError("custom properties unsupported");
    const stream = value as ReadableStream<unknown>;
    if (stream.locked) throw new TypeError("locked ReadableStream");
    const reader = stream.getReader(),
      chunks: (string | Uint8Array)[] = [];
    try {
      for (;;) {
        const result = await reader.read();
        if (result.done) break;
        if (
          typeof result.value !== "string" &&
          !(
            result.value instanceof Uint8Array && Object.getPrototypeOf(result.value) === Uint8Array.prototype
          )
        )
          throw new TypeError("unsupported stream chunk");
        chunks.push(typeof result.value === "string" ? result.value : result.value.slice());
      }
    } catch (error) {
      try {
        await reader.cancel(error);
      } catch {}
      throw error;
    } finally {
      reader.releaseLock();
    }
    return encodeFields("jsony:js:ReadableStream:1", { chunks }, context);
  },
  create(node, context) {
    fields(node, ["chunks"]);
    const chunks = read(node, "chunks", context);
    if (!Array.isArray(chunks) || chunks.some((v) => typeof v !== "string" && !(v instanceof Uint8Array)))
      throw new TypeError("invalid stream chunks");
    if (typeof ReadableStream === "undefined") throw new TypeError("ReadableStream unavailable");
    return new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(chunk);
        controller.close();
      },
    });
  },
};
