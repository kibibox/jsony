// FILE: packages/core/src/contracts/schema.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import {
  isJSONYEditorUrn,
  JSONY_SCHEMA_DIALECT,
  JSONY_TEXT_ELEMENT_EDITOR,
  validateJSONYSchema,
} from "./schema.ts";

const ordinary = [
  true,
  false,
  {},
  { type: "string" },
  { type: ["string", "null"] },
  { minimum: 0 },
  { exclusiveMaximum: 1 },
  { multipleOf: 0.1 },
  { minLength: 2 },
  { pattern: "^a" },
  { format: "date-time" },
  { enum: [null, 1, "x"] },
  { const: { $m: "ordinary" } },
  { properties: { x: false } },
  { patternProperties: { "^a": { type: "integer" } } },
  { additionalProperties: false },
  { unevaluatedProperties: false },
  { prefixItems: [{ type: "string" }, true] },
  { items: { type: "number" } },
  { contains: { const: 1 } },
  { dependentSchemas: { x: { required: ["y"] } } },
  { propertyNames: { maxLength: 5 } },
  { allOf: [true] },
  { anyOf: [false, true] },
  { oneOf: [{ type: "number" }] },
  { not: false },
  // biome-ignore lint/suspicious/noThenProperty: JSON Schema conditional keyword is data, not a thenable.
  { if: { type: "string" }, then: { minLength: 2 }, else: true },
  { $defs: { node: { properties: { child: { $ref: "#/$defs/node" } } } }, $ref: "#/$defs/node" },
  { $schema: JSONY_SCHEMA_DIALECT },
  { default: { "x-jsony": { widget: "not schema" } } },
  { examples: [{ "x-jsony": null }] },
  { description: "日本語" },
];
for (const [i, schema] of ordinary.entries())
  test(`ordinary Draft schema ${i} is unchanged and portable`, () => {
    const before = structuredClone(schema);
    validateJSONYSchema(schema);
    assert.deepEqual(schema, before);
    validateJSONYSchema(JSON.parse(JSON.stringify(schema)));
  });
const slots: [string, (s: unknown) => unknown][] = [
  ["root", (s) => s],
  ["property", (s) => ({ properties: { a: s } })],
  ["defs", (s) => ({ $defs: { a: s } })],
  ["items", (s) => ({ items: s })],
  ["prefix", (s) => ({ prefixItems: [s] })],
  ["allOf", (s) => ({ allOf: [s] })],
  ["anyOf", (s) => ({ anyOf: [s] })],
  ["oneOf", (s) => ({ oneOf: [s] })],
  ["not", (s) => ({ not: s })],
  // biome-ignore lint/suspicious/noThenProperty: JSON Schema conditional keyword is data, not a thenable.
  ["then", (s) => ({ if: true, then: s })],
  ["dependent", (s) => ({ dependentSchemas: { x: s } })],
  ["contains", (s) => ({ contains: s })],
];
for (const [name, wrap] of slots) {
  test(`${name} exact/reference assertions round trip`, () => {
    const s = wrap({ "x-jsony": { exact: "urn:type", reference: false } });
    validateJSONYSchema(s);
    validateJSONYSchema(JSON.parse(JSON.stringify(s)));
  });
  for (const [i, rule] of [
    null,
    [],
    true,
    { exact: 0 },
    { exact: " " },
    { reference: "yes" },
    { widget: "text" },
    { permissions: true },
  ].entries())
    test(`${name} rejects malformed extension ${i}`, () =>
      assert.throws(() => validateJSONYSchema(wrap({ "x-jsony": rule })), /x-jsony/));
}
for (const bad of [
  null,
  [],
  1,
  "schema",
  { properties: [] },
  { items: [] },
  { allOf: {} },
  { $schema: "http://json-schema.org/draft-07/schema#" },
])
  test(`invalid schema ${JSON.stringify(bad)}`, () => assert.throws(() => validateJSONYSchema(bad)));
test("schema accessors, cycles, excessive depth and executable values fail without invoking callbacks", () => {
  let calls = 0;
  const getter = {
    get type() {
      calls++;
      return "string";
    },
  };
  assert.throws(() => validateJSONYSchema(getter));
  assert.equal(calls, 0);
  const cyclic: Record<string, unknown> = {};
  cyclic.self = cyclic;
  assert.throws(() => validateJSONYSchema(cyclic));
  let deep: unknown = true;
  for (let i = 0; i < 300; i++) deep = { items: deep };
  assert.throws(() => validateJSONYSchema(deep), /depth/);
  assert.throws(() => validateJSONYSchema({ "x-jsony": { exact: () => "a" } }));
});
test("hostile names in schema maps are data, not prototype writes", () => {
  const s = JSON.parse('{"properties":{"__proto__":{"type":"string"},"constructor":true,"prototype":false}}');
  validateJSONYSchema(s);
  assert.equal(typeof s, "object");
  if (typeof s === "boolean") throw new Error("expected object schema");
  assert.equal(Object.getPrototypeOf(s.properties), Object.prototype);
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
});

test("metadata assertions cannot target synthetic property-name/content instances", () => {
  for (const key of ["propertyNames", "contentSchema"]) {
    assert.throws(
      () => validateJSONYSchema({ [key]: { allOf: [{ "x-jsony": { exact: "field" } }] } }),
      /synthetic/,
    );
  }
});

// Salvaged invariant from the retired compact-schema sample: schema context is descriptive,
// never permission to admit hybrid/raw descendants into canonical ingress.
test("schema anchors never legalize unexplained compact children", async () => {
  const { JSONY, validateJSONY } = await import("../index.ts");
  const hybrid = { $m: { type: "object", schema: "customer:v1" }, name: "John" };
  assert.throws(() => validateJSONY(hybrid));
  assert.throws(() => JSONY.enrich(hybrid));
  const explicit = JSONY.enrich({ name: "John" });
  assert.deepEqual(JSONY.plain(explicit), { name: "John" });
});

test("editor is portable optional opaque editor metadata, including unknown future identities", () => {
  for (const editor of [
    JSONY_TEXT_ELEMENT_EDITOR,
    "urn:fixto.live:jsony-editor:future:multilingual-v2",
    "urn:fixto.live:jsony-editor:Future/V2:select%20text",
  ]) {
    assert.equal(isJSONYEditorUrn(editor), true);
    const schema = {
      type: "object",
      required: ["source"],
      properties: {
        source: { type: ["string", "null"], enum: [null, "日本語"], default: "日本語", editor },
      },
    };
    const before = structuredClone(schema);
    validateJSONYSchema(schema);
    const serialized: typeof schema = JSON.parse(JSON.stringify(schema));
    validateJSONYSchema(serialized);
    assert.deepEqual(schema, before);
    assert.equal(serialized.properties.source.editor, editor);
    const { editor: removed, ...source } = serialized.properties.source;
    assert.equal(removed, editor);
    const stripped = { ...serialized, properties: { source } };
    const without = {
      type: "object",
      required: ["source"],
      properties: {
        source: { type: ["string", "null"], enum: [null, "日本語"], default: "日本語" },
      },
    };
    assert.deepEqual(stripped, without); // all data-semantic keywords are untouched.
    validateJSONYSchema(without);
  }
});
for (const editor of [
  null,
  undefined,
  1,
  {},
  "",
  "element-id",
  "text:element-id",
  "urn:other:text",
  "urn:fixto.live:jsony-editor:",
  "urn:fixto.live:jsony-editor:text:element id",
  "urn:fixto.live:jsony-editor:future:%zz",
]) {
  test(`malformed editor metadata rejects: ${String(editor)}`, () => {
    assert.equal(isJSONYEditorUrn(editor), false);
    assert.throws(
      () => validateJSONYSchema({ properties: { source: { type: "string", editor } } }),
      /editor|undefined/,
    );
  });
}

test("editor is interpreted only at schema positions, never inside constants/defaults/application values", () => {
  validateJSONYSchema({
    type: "object",
    default: { editor: "ordinary field" },
    examples: [{ editor: null }],
    enum: [{ editor: 1 }],
  });
  assert.throws(() => validateJSONYSchema({ items: { type: "string", editor: "informal alias" } }), /editor/);
});
