// FILE: packages/core/src/plugin/support.ts
import type { JSONYNode, JSONYDecodeContext, JSONYEncodeContext, JSONYObject } from "../contracts/types.ts";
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
