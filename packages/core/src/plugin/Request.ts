// FILE: packages/core/src/plugin/Request.ts
import type { JSONYAsyncPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const RequestPlugin: JSONYAsyncPlugin = {
  kind: "async",
  name: "Request",
  semantic: "jsony:js:Request:1",
  accepts: (value) =>
    typeof Request !== "undefined" &&
    value instanceof Request &&
    Object.getPrototypeOf(value) === Request.prototype,
  async toJSONYAsync(value, context) {
    if (Object.getOwnPropertyNames(value as object).length)
      throw new TypeError("custom properties unsupported");
    const original = value as Request;
    if (original.bodyUsed || original.body?.locked) throw new TypeError("unavailable Request body");
    const source = original.clone();
    return encodeFields(
      "jsony:js:Request:1",
      {
        url: source.url,
        method: source.method,
        headers: Array.from(source.headers.entries()),
        body: source.body === null ? null : Array.from(new Uint8Array(await source.arrayBuffer())),
      },
      context,
    );
  },
  create(node, context) {
    fields(node, ["url", "method", "headers", "body"]);
    const headers = read(node, "headers", context),
      body = read(node, "body", context);
    if (
      !Array.isArray(headers) ||
      headers.some((v) => !Array.isArray(v) || v.length !== 2 || v.some((x) => typeof x !== "string")) ||
      (body !== null && (!Array.isArray(body) || body.some((v) => !Number.isInteger(v) || v < 0 || v > 255)))
    )
      throw new TypeError("invalid Request payload");
    if (typeof Request === "undefined") throw new TypeError("Request unavailable");
    const url = read(node, "url", context),
      method = read(node, "method", context);
    if (typeof url !== "string" || typeof method !== "string") throw new TypeError("invalid Request fields");
    return new Request(url, {
      method,
      headers: headers as [string, string][],
      ...(body === null ? {} : { body: new Uint8Array(body) }),
    });
  },
};
