// FILE: packages/core/src/index.ts
export const _FILE_ = {
  path: "repo:///packages/core/src/index.ts",
  reviewLevel: 0,
} as const;

export { json4y, normalizeJSONY, withJSONYMeta, y4json } from "./contracts/json.ts";
export type { JSONYEditorUrn, JSONYSchema } from "./contracts/schema.ts";
export {
  isJSONYEditorUrn,
  JSONY_SCHEMA_DIALECT,
  JSONY_TEXT_ELEMENT_EDITOR,
  validateJSONYSchema,
} from "./contracts/schema.ts";
export type {
  JSONCompatible,
  JSONObject,
  JSONValue,
  JSONYNode,
  JSONYArray,
  JSONYAsyncContext,
  JSONYAsyncPlugin,
  JSONYAware,
  JSONYDecodeContext,
  JSONYEncodeContext,
  JSONYInput,
  JSONYLike,
  JSONYMeta,
  JSONYObject,
  JSONYOptions,
  JSONYPlugin,
  JSONYPrimitive,
  JSONYReference,
  JSONYSystemPlugin,
  JSONYType,
} from "./contracts/types.ts";
export { isJSONY, validateJSONY } from "./contracts/validate.ts";
import { compactFacade } from "./compact.ts";
import { documentFacade } from "./impl-v1/facade.ts";

type DocumentMethods = Pick<
  typeof documentFacade,
  "enrich" | "plain" | "simplify" | "asyncEnrich" | "asyncStringify"
>;
export const JSONY: typeof compactFacade & DocumentMethods & { readonly document: typeof documentFacade } =
  Object.freeze({
    ...compactFacade,
    enrich: documentFacade.enrich,
    plain: documentFacade.plain,
    simplify: documentFacade.simplify,
    asyncEnrich: documentFacade.asyncEnrich,
    asyncStringify: documentFacade.asyncStringify,
    document: documentFacade,
  });

/** @deprecated Use JSONY.document instead. */
export const JSONYDocument: typeof documentFacade = JSONY.document;
export { js4y, y4js } from "./impl-v1/javascript.ts";
export * from "./plugin/index.ts";
export type { CompactOptions } from "./compact.ts";
