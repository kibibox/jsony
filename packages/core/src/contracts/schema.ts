// FILE: packages/core/src/contracts/schema.ts
import type { JSONObject, JSONValue } from "./types.ts";
import { assertJSON } from "./validate.ts";

export const JSONY_SCHEMA_DIALECT = "https://json-schema.org/draft/2020-12/schema";
/** Opaque semantic authoring identity. This namespace never identifies a component or data codec. */
export type JSONYEditorUrn = `urn:fixto.live:jsony-editor:${string}`;
export const JSONY_TEXT_ELEMENT_EDITOR =
  "urn:fixto.live:jsony-editor:text:element-id" as const satisfies JSONYEditorUrn;
export function isJSONYEditorUrn(value: unknown): value is JSONYEditorUrn {
  return (
    typeof value === "string" &&
    /^urn:fixto\.live:jsony-editor:(?:[A-Za-z0-9._~!$&'()*+,;=:@-]|%[0-9A-Fa-f]{2})(?:[A-Za-z0-9._~!$&'()*+,;=:@/?#-]|%[0-9A-Fa-f]{2})*$/.test(
      value,
    )
  );
}
/** Ordinary Draft 2020-12, with optional JSONY assertions and non-validating semantic editor metadata. */
export type JSONYSchema =
  | boolean
  | (JSONObject & {
      /** Optional semantic editor annotation; ignored by all data constraints. Unknown URNs are valid.
       * Removing editor annotations must never change the valid-value set. */
      readonly editor?: JSONYEditorUrn;
      readonly "x-jsony"?: { readonly exact?: string; readonly reference?: boolean };
    });
/** Checks portable JSON and the extension vocabulary, not all JSON Schema keywords.
 * A Draft 2020-12 validator owns standard schema/data validation. No resolution occurs.
 */
export function validateJSONYSchema(input: unknown): asserts input is JSONYSchema {
  assertJSON(input, "$schema", false);
  const maps = new Set(["$defs", "definitions", "properties", "patternProperties", "dependentSchemas"]);
  const singles = new Set([
    "items",
    "contains",
    "additionalProperties",
    "unevaluatedProperties",
    "unevaluatedItems",
    "propertyNames",
    "not",
    "if",
    "then",
    "else",
    "contentSchema",
  ]);
  const lists = new Set(["prefixItems", "allOf", "anyOf", "oneOf"]);
  function visit(value: JSONValue, path: string, metadata = true): void {
    if (typeof value === "boolean") return;
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new TypeError(`${path}: schema must be object or boolean`);
    const schema = value as JSONObject;
    if (schema.$schema !== undefined && schema.$schema !== JSONY_SCHEMA_DIALECT)
      throw new TypeError(`${path}: unsupported schema dialect`);
    if (Object.hasOwn(schema, "editor") && !isJSONYEditorUrn(schema.editor))
      throw new TypeError(`${path}: invalid editor URN`);
    if (Object.hasOwn(schema, "x-jsony")) {
      if (!metadata) throw new TypeError(`${path}: metadata assertion on synthetic instance`);
      const ext = schema["x-jsony"];
      if (!ext || typeof ext !== "object" || Array.isArray(ext))
        throw new TypeError(`${path}: x-jsony must be object`);
      for (const [key, value] of Object.entries(ext)) {
        if (key === "exact" && typeof value === "string" && value.trim()) continue;
        if (key === "reference" && typeof value === "boolean") continue;
        throw new TypeError(`${path}: invalid x-jsony ${key}`);
      }
    }
    for (const [key, child] of Object.entries(schema)) {
      if (maps.has(key)) {
        if (!child || typeof child !== "object" || Array.isArray(child))
          throw new TypeError(`${path}/${key}: schema map required`);
        for (const [name, sub] of Object.entries(child)) visit(sub, `${path}/${key}/${name}`, metadata);
      } else if (singles.has(key))
        visit(child, `${path}/${key}`, metadata && key !== "propertyNames" && key !== "contentSchema");
      else if (lists.has(key)) {
        if (!Array.isArray(child)) throw new TypeError(`${path}/${key}: schema list required`);
        child.forEach((sub, i) => {
          visit(sub, `${path}/${key}/${i}`, metadata);
        });
      }
    }
  }
  visit(input as JSONValue, "$");
}
