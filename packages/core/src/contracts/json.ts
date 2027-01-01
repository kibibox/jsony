// FILE: packages/core/src/contracts/json.ts
import type { JSONValue, JSONYNode, JSONYArray, JSONYInput, JSONYMeta, JSONYPrimitive } from "./types.ts";
import { assertJSON, fail, isRecord, validateJSONY } from "./validate.ts";

/** Strict JSON conversion; never invokes toJSON or extension hooks. */
export function json4y(value: JSONValue): JSONYNode {
  assertJSON(value);
  function convert(value: JSONValue): JSONYNode {
    if (Array.isArray(value)) return { $m: { type: "array" }, $a: value.map(convert) };
    if (value !== null && typeof value === "object") {
      return Object.fromEntries([
        ["$m", { type: "object" }],
        ...Object.entries(value).map(([k, v]) => [k, convert(v)]),
      ]) as JSONYNode;
    }
    return { $m: { type: value === null ? "null" : typeof value }, $v: value } as JSONYNode;
  }
  return convert(value);
}
/** Preserve canonical inputs by identity; collisions/hybrids fail, never retry as JSON. */
export function normalizeJSONY(value: JSONYInput): JSONYNode {
  if (isRecord(value) && Object.hasOwn(value, "$m")) {
    validateJSONY(value);
    return value;
  }
  return json4y(value as JSONValue);
}
/** Strict projection: context is discarded, unrepresentable payloads fail. */
export function y4json(input: JSONYInput): JSONValue {
  const root = normalizeJSONY(input);
  function project(node: JSONYNode): JSONValue {
    if (node.$m.type === "reference" || node.$m.jsNumber === true)
      fail("$", "JSON projection cannot represent references or extended numbers");
    if (node.$m.type === "array") return (node as JSONYArray).$a.map(project);
    if (node.$m.type === "object")
      return Object.fromEntries(
        Object.entries(node)
          .filter(([k]) => k !== "$m")
          .map(([k, v]) => [k, project(v as JSONYNode)]),
      );
    return (node as JSONYPrimitive).$v;
  }
  return project(root);
}
function equal(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (
    typeof a !== "object" ||
    a === null ||
    typeof b !== "object" ||
    b === null ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const left = Object.entries(a),
    right = Object.entries(b);
  return (
    left.length === right.length &&
    left.every(([k, v]) => Object.hasOwn(b, k) && equal(v, (b as Record<string, unknown>)[k]))
  );
}
/** Add context without mutating input or silently overwriting existing context. */
export function withJSONYMeta(input: JSONYInput, additions: Readonly<Record<string, JSONValue>>): JSONYNode {
  const node = normalizeJSONY(input);
  assertJSON(additions, "$metadata", false);
  if (!isRecord(additions)) fail("$metadata", "expected a metadata object");
  for (const [key, value] of Object.entries(additions)) {
    if (Object.hasOwn(node.$m, key)) {
      if (!equal(node.$m[key], value)) fail(`$m.${key}`, "metadata conflict");
    } else if (["type", "id", "local", "jsNumber"].includes(key)) {
      fail(`$m.${key}`, "reserved core metadata");
    }
  }
  const result = { ...node, $m: { ...node.$m, ...additions } as JSONYMeta };
  validateJSONY(result);
  return result;
}
