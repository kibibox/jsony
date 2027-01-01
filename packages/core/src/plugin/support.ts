// FILE: packages/core/src/plugin/support.ts
import type { JSONYNode, JSONYDecodeContext, JSONYEncodeContext, JSONYObject } from "../contracts/types.ts";

/** @internal */
export function hasCustomKeys(view: ArrayBufferView): boolean {
  const keys = Reflect.ownKeys(view);
  // A genuine typed array always owns exactly one index per element.
  // Read the intrinsic length so a shadowing property cannot hide extra keys.
  if (ArrayBuffer.isView(view))
    return keys.length !== Reflect.get(Object.getPrototypeOf(Uint8Array.prototype), "length", view);
  // Proxies and prototype impostors must still go through the original checks.
  return keys.some(
    (k) => typeof k !== "string" || !/^(0|[1-9][0-9]*)$/.test(k) || Number(k) >= Reflect.get(view, "length"),
  );
}

/** @internal */
export function byteList(buffer: ArrayBufferLike): number[] {
  const view = new Uint8Array(buffer);
  const bytes = new Array<number>(view.length);
  for (let i = 0; i < view.length; i++) bytes[i] = view[i] as number;
  return bytes;
}
/** @internal */
export function validBytes(bytes: unknown): bytes is number[] {
  if (!Array.isArray(bytes)) return false;
  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes[i];
    if (!Number.isInteger(byte) || byte < 0 || byte > 255) return false;
  }
  return true;
}

export function encodeFields(
  semantic: string,
  values: Record<string, unknown>,
  context?: JSONYEncodeContext,
): JSONYNode {
  if (!context) throw new TypeError("plugin graph context required");
  return Object.fromEntries([
    ["$m", { type: "object", plugin: semantic }],
    ...Object.entries(values).map(([key, value]) => [key, context.encode(value)]),
  ]) as JSONYNode;
}
export function fields(node: JSONYNode, names: readonly string[]): void {
  if (
    node.$m.type !== "object" ||
    Object.keys(node).length !== names.length + 1 ||
    names.some((name) => !Object.hasOwn(node, name))
  )
    throw new TypeError("invalid plugin fields");
}
export function read(node: JSONYNode, key: string, context: JSONYDecodeContext): unknown {
  return context.decode((node as JSONYObject)[key] as JSONYNode);
}
