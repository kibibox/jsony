<!-- FILE: packages/core/docs/api.md -->
# API reference

The ESM entry is `@kibibox/jsony`. Each optional binary adapter depends on the exact matching core version. See [installation](https://github.com/kibibox/jsony/blob/main/README.md#install-from-npm).

## JSONY

```js
import { JSONY } from "@kibibox/jsony";
```

| Operation | Methods and results |
| --- | --- |
| Serialization and restoration | `JSONY.stringify(value)` writes compact text. `JSONY.parse(text)` restores a value of type `unknown`. |
| Conversion | `JSONY.encode(value)` returns a JSON-compatible value. `JSONY.decode(data)` restores a value. `JSONY.compact(document)` preserves annotations and `JSONY.annotate(data)` reconstructs compatible documents. |
| Document operations | `JSONY.enrich(value)` produces a document. `JSONY.plain(value)` and `JSONY.simplify(value)` project representable data to a JSON value and JSON text. Use `JSONY.document.stringify(value)` and `JSONY.document.parse(text)` for annotated text. |
| Asynchronous operations | `JSONY.asyncEncode(value)` returns `Promise<JSONValue>` for compact data. `JSONY.asyncEnrich(value)` returns `Promise<JSONYNode>`. `JSONY.asyncStringify(value)` returns `Promise<string>` for annotated text. |
| Configuration | `JSONY.create(options)` creates a frozen compact codec. `JSONY.document.applyPlugins(list)` affects document operations, including their direct aliases, without configuring compact codecs. |

The annotated grammar excludes compact bigint, undefined and application dollar fields.

create({prefix:"@"}) returns a frozen codec. Alternatively pass keys with distinct meta, value and array names. Supply plugins to replace defaults. See [configuration](https://github.com/kibibox/jsony/blob/main/docs/configuration.md).

## Native entry

Import `JSONY` from `@kibibox/jsony/native`. All four synchronous methods accept a second optional `JSONYOptions`. Supplying plugins replaces the default set for that call. The native entry ignores root global configuration.

| Method | Result |
| --- | --- |
| stringify(value: unknown) | string of encoded data |
| parse(text: string) | unknown restored from a JSONY envelope |
| encode(value: unknown) | JSONYNode graph with local IDs |
| decode(document: unknown) | unknown restored after structural checks |

Plain JSON text without a JSONY envelope is rejected here. Syntax errors propagate. Invalid structures, unsupported types, ambiguous codecs and external reference restoration throw. Host APIs and trusted plugins may raise other exceptions. Narrow results at runtime. No generic interface assertion is implied.

## Document entry

Import from `@kibibox/jsony`. The `JSONY.document` methods accept ordinary data or validated documents. Use this entry to retain metadata. Existing applications importing the deprecated alias `JSONYDocument` can continue using it. New code can access the same document API through `JSONY.document`.

| Operation | Behavior |
| --- | --- |
| parse(text) | Parse JSON text and normalize to JSONYNode |
| enrich(value), stringify(value) | Canonical document or canonical text |
| plain(value), simplify(value) | Strict JSON projection or its text, discarding context where representable |
| asyncEnrich(value), asyncStringify(value) | Promise of document or text after supported materialization |
| applyPlugins(list), defaultPlugins | Replace document plugin configuration, restore with the frozen default list |

Top-level facade calls snapshot configuration. Nested async work uses the supplied context. Promises settle to values. Blob and File require platform support. Streams may be consumed. Authority and executable state cannot be transported. See [async policies](https://github.com/kibibox/jsony/blob/main/packages/core/docs/facade.md).

## Root named exports

* `json4y` converts validated strict JSON trees. `y4json` projects representable nodes, rejecting unrepresentable references and extended numbers. `normalizeJSONY` accepts either a JSON tree or a claimed document. `withJSONYMeta` adds compatible ordinary JSON metadata and rejects reserved collisions.
* `js4y` and `y4js` convert graphs with optional explicit plugin options. `validateJSONY` asserts structure or throws. `isJSONY` is its boolean guard. Neither validates application semantics.
* `JSONValue` and `JSONObject` describe JSON trees. `JSONCompatible<T>` is a static helper. `JSONYInput` and `JSONYLike` cover input shapes. `JSONYNode` unites `JSONYPrimitive`, `JSONYArray`, `JSONYObject` and `JSONYReference`. `JSONYType` selects the node kind. `JSONYMeta` holds ordinary JSON metadata. `$m.type` discriminates nodes, `$a` holds array children, `$v` holds scalar values or reference targets. Object children are named nodes. Local references require a matching container ID. External identifiers are inert.
* `JSONYAware` supplies a conversion hook. `JSONYOptions.plugins` accepts `JSONYSystemPlugin` entries. `JSONYPlugin` defines sync recognition and conversion. Semantic codecs use a unique semantic string, create and optional hydrate. Use `JSONYEncodeContext.encode` and `JSONYDecodeContext.decode` for connected children. `JSONYAsyncPlugin` uses `JSONYAsyncContext` for operation-bound materialization. `defaultJSONYPlugins` contains sync plugins. `defaultSystemPlugins` includes async policies. Individual named plugin exports and their runtime names appear in [capabilities](capabilities.json). See [plugin authoring](https://github.com/kibibox/jsony/blob/main/packages/core/docs/plugins.md).
* `JSONYSchema` describes a schema, `JSONYEditorUrn` an opaque editor identifier. `isJSONYEditorUrn` tests the identifier. `validateJSONYSchema` checks supported declarations, not application instances. `JSONY_SCHEMA_DIALECT` and `JSONY_TEXT_ELEMENT_EDITOR` identify the dialect and text editor. See [schema](https://github.com/kibibox/jsony/blob/main/packages/core/docs/schema.md).
* `_FILE_` is tooling metadata. Avoid depending on it.

For restricted environments check constructor availability. See [security](../SECURITY.md) before handling untrusted input.

## Binary and dictionary entry points

Use BinaryOptions and BinaryCodec from @kibibox/jsony/binary. Each adapter supplies id, version, capabilities, create(options), encode(value), decode(bytes), encodeDocument(doc) and decodeDocument(bytes). CBOR also supplies sequence(bytes). Options accept prefix or keys, plugins, views, dictionary, registry, external and limits. Partial views require an explicit views "full" policy to preserve backing identity.

The optional @kibibox/jsony/dictionary entry exports dictionary(properties, revision?), importDictionary(manifest), dictionaries(list), analyzeProperties(records), trainDictionary(records, options?) and DictionaryError. Preparation and training return promises. Lookups and encoding remain synchronous. See [wire profiles](https://github.com/kibibox/jsony/blob/main/docs/formats.md) and [dictionary identity](https://github.com/kibibox/jsony/blob/main/docs/dictionaries.md).

## Optional attachment provider

Import storage, StorageError and the types BinaryHandle, BinaryReference and BinaryProvider from @kibibox/jsony/storage. Use storage({ provider, threshold: 8192 }) for compact storage with an application-defined provider. stringifyAsync(value) returns Promise<string>. parseAsync(text, mode?) returns Promise<unknown>. encodeAsync(value, adapter) and decodeAsync(bytes, adapter, mode?) use matching adapters. encodeDocumentAsync(value) and decodeDocumentAsync(doc, mode?) use the annotated subset. Modes are eager, reference and lazy. Only lazy handles have load(). The synchronous stringify and parse methods never perform I/O. See [policies and provider contract](https://github.com/kibibox/jsony/blob/main/docs/external-binary-storage.md).
