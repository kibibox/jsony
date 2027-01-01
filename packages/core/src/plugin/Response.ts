// FILE: packages/core/src/plugin/Response.ts
import type { JSONYAsyncPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const ResponsePlugin: JSONYAsyncPlugin = {
  kind: "async",
  name: "Response",
  semantic: "jsony:js:Response:1",
  accepts: (value) =>
    typeof Response !== "undefined" &&
    value instanceof Response &&
    Object.getPrototypeOf(value) === Response.prototype,
  async toJSONYAsync(value, context) {
    if (Object.getOwnPropertyNames(value as object).length)
      throw new TypeError("custom properties unsupported");
    const original = value as Response;
    if (original.status < 200 || original.status > 599) throw new TypeError("unsupported Response status");
    if (original.bodyUsed || original.body?.locked) throw new TypeError("unavailable Response body");
    const source = original.clone();
    return encodeFields(
      "jsony:js:Response:1",
      {
        status: source.status,
        statusText: source.statusText,
        headers: Array.from(source.headers.entries()),
        body: source.body === null ? null : Array.from(new Uint8Array(await source.arrayBuffer())),
      },
      context,
    );
  },
  create(node, context) {
    fields(node, ["status", "statusText", "headers", "body"]);
    const headers = read(node, "headers", context),
      body = read(node, "body", context);
    if (
      !Array.isArray(headers) ||
      headers.some((v) => !Array.isArray(v) || v.length !== 2 || v.some((x) => typeof x !== "string")) ||
      (body !== null && (!Array.isArray(body) || body.some((v) => !Number.isInteger(v) || v < 0 || v > 255)))
    )
      throw new TypeError("invalid Response payload");
    if (typeof Response === "undefined") throw new TypeError("Response unavailable");
    const status = read(node, "status", context),
      statusText = read(node, "statusText", context);
    if (typeof status !== "number" || typeof statusText !== "string")
      throw new TypeError("invalid Response fields");
    return new Response(body === null ? null : new Uint8Array(body), {
      status,
      statusText,
      headers: headers as [string, string][],
    });
  },
};
