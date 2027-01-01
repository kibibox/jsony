// FILE: packages/core/src/contracts/types.ts
export type JSONValue = null | boolean | number | string | readonly JSONValue[] | JSONObject;
export interface JSONObject {
  readonly [key: string]: JSONValue;
}
export type JSONYType = "object" | "array" | "string" | "number" | "boolean" | "null" | "reference";
/** Metadata is ordinary JSON; type/exact/id/local/jsNumber belong to core grammar. */
export type JSONYMeta = JSONObject & {
  readonly type: JSONYType;
  readonly exact?: string;
  readonly id?: string;
  readonly local?: true;
  readonly jsNumber?: true;
  /** Opaque local working context for this value, never checked data or authority. */
  readonly hypotheses?: JSONValue;
};
export interface JSONYObject {
  readonly $m: JSONYMeta & { readonly type: "object" };
  // TypeScript cannot exclude a literal key from a string index. Validation
  // enforces that every entry except $m is a canonical JSONYNode child.
  readonly [key: string]: JSONYNode | JSONYMeta;
}
export interface JSONYArray {
  readonly $m: JSONYMeta & { readonly type: "array" };
  readonly $a: readonly JSONYNode[];
}
export type JSONYPrimitive =
  | { readonly $m: JSONYMeta & { readonly type: "string" }; readonly $v: string }
  | { readonly $m: JSONYMeta & { readonly type: "number" }; readonly $v: number }
  | { readonly $m: JSONYMeta & { readonly type: "boolean" }; readonly $v: boolean }
  | { readonly $m: JSONYMeta & { readonly type: "null" }; readonly $v: null };
export interface JSONYReference {
  readonly $m: JSONYMeta & { readonly type: "reference" };
  readonly $v: string;
}
export type JSONYNode = JSONYObject | JSONYArray | JSONYPrimitive | JSONYReference;
export type JSONYInput = JSONValue | JSONYNode;
export interface JSONYAware {
  toJSONY(): JSONYNode;
}
export interface JSONYEncodeContext {
  encode(value: unknown): JSONYNode;
}
export interface JSONYDecodeContext {
  decode(node: JSONYNode): unknown;
}
/** Legacy outputs are self-contained. Semantic plugins use the current graph context. */
export interface JSONYPlugin {
  readonly name: string;
  accepts(value: unknown): boolean;
  readonly semantic?: string;
  toJSONY(value: unknown, context?: JSONYEncodeContext): JSONYNode;
  create?(node: JSONYNode, context: JSONYDecodeContext): object;
  hydrate?(value: object, node: JSONYNode, context: JSONYDecodeContext): void;
}
export interface JSONYOptions {
  readonly plugins?: readonly JSONYSystemPlugin[];
}

/** Async callbacks retain their operation through this explicit context, not ambient state. */
export interface JSONYAsyncContext extends JSONYEncodeContext {
  enrich(value: unknown): Promise<JSONYNode>;
  stringify(value: unknown): Promise<string>;
}
/** Synchronous recognition; exactly one of conversion or transparent materialization. */
export interface JSONYAsyncPlugin {
  readonly kind: "async";
  readonly name: string;
  accepts(value: unknown): boolean;
  readonly semantic?: string;
  toJSONYAsync?(value: unknown, context: JSONYAsyncContext): Promise<JSONYNode>;
  materialize?(value: unknown): Promise<{ value: unknown }>;
  create?(node: JSONYNode, context: JSONYDecodeContext): object;
  hydrate?(value: object, node: JSONYNode, context: JSONYDecodeContext): void;
}
export type JSONYSystemPlugin = JSONYPlugin | JSONYAsyncPlugin;
export type JSONYLike = JSONYNode | JSONObject;

type IsAny<T> = 0 extends 1 & T ? true : false;

/** Compile-time JSON-compatible shape without requiring object index signatures.
 * Optional properties mean absence (requires exactOptionalPropertyTypes); explicit
 * undefined, including array elements, is excluded. Existing JSONY nodes are retained.
 * This is structural typing, not runtime validation of prototypes, cycles or numbers.
 */
export type JSONCompatible<T> =
  IsAny<T> extends true
    ? never
    : unknown extends T
      ? never
      : T extends JSONYInput
        ? T
        : T extends null | boolean | number | string
          ? T
          : T extends (...args: never[]) => unknown
            ? never
            : T extends readonly unknown[]
              ? { [K in keyof T]: JSONCompatible<T[K]> }
              : T extends object
                ? {
                    [K in keyof T]: K extends symbol ? never : JSONCompatible<Required<T>[K]>;
                  }
                : never;
