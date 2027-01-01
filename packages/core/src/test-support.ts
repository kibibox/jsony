// FILE: packages/core/src/test-support.ts
import assert from "node:assert/strict";
import { type JSONValue, type JSONYNode, json4y, normalizeJSONY, validateJSONY, y4json } from "./index.ts";
export function wire<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}
export function roundTrip(value: JSONValue): void {
  const encoded = json4y(value);
  validateJSONY(encoded);
  assert.deepEqual(y4json(encoded), value);
  assert.deepEqual(y4json(json4y(y4json(encoded))), value);
  assert.equal(normalizeJSONY(normalizeJSONY(encoded)), encoded);
}
export function bad(value: unknown, pattern: RegExp = /JSONY/): void {
  assert.throws(() => validateJSONY(value), pattern);
  assert.throws(() => validateJSONY(value), pattern);
}
export function canonical(value: unknown): JSONYNode {
  validateJSONY(value);
  return value;
}
