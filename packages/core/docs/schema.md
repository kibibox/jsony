<!-- FILE: packages/core/docs/schema.md -->
# JSONY Schema

`JSONYSchema` accepts ordinary JSON Schema unchanged. The baseline is
`https://json-schema.org/draft/2020-12/schema`, exported as `JSONY_SCHEMA_DIALECT`.
Boolean schemas are supported. `validateJSONYSchema(unknown)` checks portable ordinary
JSON, bounded depth and the JSONY vocabulary in schema positions; it is **not** a full
JSON Schema validator. Standard keyword correctness and instance evaluation belong to
mature validators in consumers. Schema constants/defaults/examples remain ordinary JSON.

The data-assertion extension is:

```json
{"type":"string","x-jsony":{"exact":"urn:type:asset","reference":true}}
```

- `exact` asserts a nonempty exact identity equal to the corresponding node's `$m.exact`.
- `reference` asserts whether its structural type is `reference`.
- Neither property adds metadata or authorizes editing. Unknown extension properties fail.

Standard constraints apply to logical payloads. For validation only, a reference has its
anchor string as payload, without resolution; an exact plugin value has its encoded
payload, without native restoration. These are validation semantics, **not permission
to flatten graphs into editable JSON**. A validator must pair each instance location
with its canonical node when interpreting `x-jsony`, including beneath applicators and
local schema references.

Schema descriptions do not grant authority. `$m.permissions` remains subsystem-owned
context; servers independently authorize operations. Schemas contain no executable
callbacks, UI layouts, widgets or application behavior.

No kernel/traversal change was needed. Canonical ingress rejects raw descendants
beneath `$m`; a schema anchor alone cannot legalize a hybrid.
Production compact expansion, schema retrieval and semantic metadata generation are
explicitly deferred. Standard local `$ref` recursion is supported by the consumer's
validator over finite payload trees; no network resolver is installed.

## Semantic editor annotation

```json
{"type":"string","editor":"urn:fixto.live:jsony-editor:text:element-id"}
```

`editor` is optional editor metadata, not a data constraint. Removing every editor
annotation must preserve the valid-value set, including type, required, enum,
nullability, defaults, bounds and unions. Full validators ignore this annotation.
Unknown future editor identities remain valid and generic UI fallback is expected.
Schemas never name React, CSS, a component, layout or exact gesture implementation.

`JSONYEditorUrn` is `urn:fixto.live:jsony-editor:${string}`. `isJSONYEditorUrn`
checks the exact namespace and a nonempty portable URI suffix (including uppercase
characters and valid percent escapes), rejecting whitespace/malformed escapes. Consumers look up the entire URN without
splitting it. `JSONY_TEXT_ELEMENT_EDITOR` exports the first identity above.
`validateJSONYSchema` checks annotation syntax at schema positions, retains it
unchanged, and never inserts metadata or transforms values. Constants/defaults/
examples remain ordinary data, not nested schema annotations. JSONY has no UI imports.
