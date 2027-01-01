// FILE: packages/core/src/native.ts
import type { JSONYNode, JSONYOptions } from "./contracts/types.ts";
import { js4y, y4js } from "./impl-v1/javascript.ts";
export const _FILE_ = { path: "repo:///packages/core/src/native.ts", reviewLevel: 0 } as const;

// Keep the document-facing entry compatible. This entry always starts from native data.
function encode(value: unknown, options?: JSONYOptions): JSONYNode {
  return js4y(value, options);
}
function decode(document: unknown, options?: JSONYOptions): unknown {
  if (!document || typeof document !== "object" || !Object.hasOwn(document, "$m"))
    throw new TypeError("Expected a JSONY document");
  return y4js(document as JSONYNode, options);
}
function parse(text: string, options?: JSONYOptions): unknown {
  if (typeof text !== "string") throw new TypeError("Expected JSONY text");
  return decode(JSON.parse(text), options);
}
function stringify(value: unknown, options?: JSONYOptions): string {
  return JSON.stringify(encode(value, options));
}
export const JSONY = Object.freeze({ encode, decode, parse, stringify });
