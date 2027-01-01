// FILE: scripts/naming.test.ts
import assert from "node:assert/strict";
import test from "node:test";
import { canonical, inspect } from "./naming.ts";

test("canonical tokens respect word boundaries", () => {
  for (const name of [
    "JSON", "json", "JSONY", "jsony", "JSONYNode", "JSONYDocument", "JSONYPlugin", "JSONYInput",
    "JSONYMeta", "JSONYAsyncContext", "JSONValue", "JSONObject", "JSONCompatible", "normalizeJSONY",
    "validateJSONY", "toJSONY", "toJSONYAsync", "fromJSONY", "jsonyPlugin", "jsonValue",
    "defaultJSONYPlugins", "toJSON", "jsonify",
  ]) assert.equal(canonical(name), name);
  for (const name of [
    "Jsony", "JsonY", "JSONy", "jsonY", "JsonyPlugin", "JsonyInput", "JsonValue", "JsonObject",
    "normalizeJsony", "validateJsony", "toJsony", "toJsonyAsync", "defaultJsonyPlugins",
    "JsoN", "jSON", "jSONY", "JSON_Y",
  ]) assert.notEqual(canonical(name), name);
  assert.equal(canonical("Jsony"), "JSONYNode");
});

test("external compiler option does not exempt nearby plugin declarations or dispatch", () => {
  const errors = inspect("example.ts", [
    "type Option = typeof compilerOptions.resolveJsonModule",
    "interface Plugin { toJsony(): unknown }",
    'type Hook = "toJsonyAsync"',
  ].join("\n"));
  assert.deepEqual(errors, ["example.ts:2 toJsony -> toJSONY", "example.ts:3 toJsonyAsync -> toJSONYAsync"]);
});
