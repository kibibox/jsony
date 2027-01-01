// FILE: packages/core/src/contracts/validate.ts
import type { JSONYNode } from "./types.ts";

export function fail(path: string, message: string): never {
  throw new TypeError(`JSONY ${path}: ${message}`);
}
export function isRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
/** Reject invisible data, accessors, exotic objects and lossy array shapes. */
export function keys(value: object, path: string): string[] {
  const array = Array.isArray(value);
  if (!array && !isRecord(value)) fail(path, "expected a plain object");
  if (array && Object.getPrototypeOf(value) !== Array.prototype) fail(path, "expected a plain array");
  const result = Reflect.ownKeys(value);
  let count = 0;
  for (const key of result) {
    if (array && key === "length") continue;
    if (typeof key !== "string") fail(path, "symbol keys are not JSON");
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor?.enumerable || !("value" in descriptor))
      fail(path, "expected enumerable data properties");
    if (array) {
      if (key !== String(count) && (!/^(0|[1-9][0-9]*)$/.test(key) || Number(key) >= value.length))
        fail(path, "array has a non-index property");
      result[count++] = key;
    }
  }
  if (array) {
    if (count !== value.length) fail(path, "sparse arrays are not JSON");
    result.length = count;
  }
  return result as string[];
}
export function assertJSON(value: unknown, path = "$", domain = true, active = new Set<object>()): void {
  if (active.size >= 256) fail(path, "depth limit (256 nodes) exceeded");
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number" && Number.isFinite(value)) return;
  if (typeof value !== "object" || value === null) fail(path, "expected a finite JSON value");
  if (active.has(value)) fail(path, "cyclic JSON; use js4y");
  active.add(value);
  for (const key of keys(value, path)) {
    if (domain && key.startsWith("$")) fail(`${path}.${key}`, "reserved $ property");
    assertJSON((value as Record<string, unknown>)[key], `${path}.${key}`, domain, active);
  }
  active.delete(value);
}
function anchor(value: unknown, path: string): void {
  if (typeof value !== "string" || value.trim().length === 0) fail(path, "expected a nonempty string anchor");
}
export function validateJSONY(value: unknown): asserts value is JSONYNode {
  validateStructure(value);
}

// Internal compact parser only. The scan validated the metadata as JSON and
// expansion built the node envelopes and dense child arrays. Apply the same
// grammar and reference checks, indexing these nodes in the same traversal.
/** @internal */
export function indexExpanded(root: JSONYNode) {
  const index = { nodes: new Set<JSONYNode>(), anchors: new Map<string, JSONYNode>() };
  validateStructure(root, index);
  return index;
}

function validateStructure(value: unknown, index?: ReturnType<typeof indexExpanded>) {
  const ids = new Set<string>();
  const refs: { anchor: string; path: string }[] = [];
  const active = new Set<object>();
  function visit(node: unknown, path: string): void {
    if (!isRecord(node)) fail(path, "expected a canonical JSONY node");
    if (active.size >= 256) fail(path, "depth limit (256 nodes) exceeded");
    if (active.has(node)) fail(path, "cyclic document; encode identity with local references");
    active.add(node);
    const fields = index ? Object.keys(node) : keys(node, path);
    const meta = node.$m;
    if (!isRecord(meta)) fail(path, "missing or malformed $m");
    if (!index) assertJSON(meta, `${path}.$m`, false);
    else index.nodes.add(node as JSONYNode);
    const type = meta.type;
    if (
      typeof type !== "string" ||
      !["object", "array", "string", "number", "boolean", "null", "reference"].includes(type)
    ) {
      fail(path, "unknown structural type");
    }
    if (Object.hasOwn(meta, "exact")) anchor(meta.exact, `${path}.$m.exact`);
    if (Object.hasOwn(meta, "id")) {
      anchor(meta.id, `${path}.$m.id`);
      if (type !== "object" && type !== "array") fail(path, "id requires a container");
      if (ids.has(meta.id as string)) fail(path, "duplicate local id");
      ids.add(meta.id as string);
      index?.anchors.set(meta.id as string, node as JSONYNode);
    }
    if (Object.hasOwn(meta, "local") && (type !== "reference" || meta.local !== true)) {
      fail(path, "local must be true on a reference");
    }
    if (
      Object.hasOwn(meta, "jsNumber") &&
      (type !== "string" ||
        meta.jsNumber !== true ||
        typeof node.$v !== "string" ||
        !["Infinity", "-Infinity", "NaN", "-0"].includes(node.$v))
    ) {
      fail(path, "invalid extended number");
    }
    for (const field of fields) {
      if (field === "$m") continue;
      if (type === "object") {
        if (field.startsWith("$")) fail(`${path}.${field}`, "reserved $ property");
        visit(node[field], `${path}.${field}`);
      } else if (field !== (type === "array" ? "$a" : "$v")) {
        fail(`${path}.${field}`, "unexpected node property");
      }
    }
    if (type === "array") {
      if (!Array.isArray(node.$a)) fail(path, "array requires $a");
      if (!index) keys(node.$a, `${path}.$a`);
      node.$a.forEach((child, index) => {
        visit(child, `${path}.$a[${index}]`);
      });
    } else if (type === "reference") {
      anchor(node.$v, `${path}.$v`);
      if (meta.local === true) refs.push({ anchor: node.$v as string, path });
    } else if (type !== "object") {
      const payload = node.$v;
      if (
        !Object.hasOwn(node, "$v") ||
        (type === "null" ? payload !== null : typeof payload !== type) ||
        (type === "number" && !Number.isFinite(payload))
      )
        fail(path, "primitive type/payload mismatch");
    }
    active.delete(node);
  }
  visit(value, "$");
  for (const ref of refs) if (!ids.has(ref.anchor)) fail(ref.path, "dangling local reference");
}
export function isJSONY(value: unknown): value is JSONYNode {
  try {
    validateJSONY(value);
    return true;
  } catch {
    return false;
  }
}
