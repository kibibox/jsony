<!-- FILE: packages/core/docs/ai-integration.md -->
# Integrating JSONY

JSONY 1.0.3 supports Node.js 24 and 26. Use native JSON for ordinary trusted trees. For rich values use JSONY from @kibibox/jsony. stringify(unknown) returns string, parse(string) and decode(unknown) return unknown, encode(unknown) returns JSONValue. Check runtime types.

```js
import { JSONY } from "@kibibox/jsony";
const j = JSONY.create({ prefix: "@" });
const x = j.parse(j.stringify({ $gt: 42n, when: new Date(0) }));
if (!(x.when instanceof Date) || x.$gt !== 42n) throw Error();
```

Use named CBOR, MessagePack or BSON from @kibibox/jsony-cbor, @kibibox/jsony-msgpack or @kibibox/jsony-bson. encode(value) gives Uint8Array. decode(bytes) restores unknown. Write bytes directly to a file or BLOB. Match codec, prefix, plugins and dictionary. Compact supports dense graphs, scalars including undefined and BigInt, special numbers, Date, Map, Set, RegExp, errors, URLs and fixed binary views. Copy partial views or explicitly allow views "full". Avoid sparse arrays, functions, getters and unsupported classes. Use JSONY.enrich(value) for inspection and JSONY.document.parse(text) for annotated V1 text. JSONY.plain and JSONY.simplify project representable data to JSON values and text. JSONY.asyncEnrich and JSONY.asyncStringify produce annotated documents and text. Use explicit asyncEncode for supported platform materialization.

Use await dictionary(names,revision) from @kibibox/jsony/dictionary and adapter.create({dictionary:d}). Retain d.manifest(). On JSONY_DICTIONARY_NOT_FOUND verify a trusted manifest with await importDictionary(manifest) and retry with adapter.create({registry:dictionaries([d])}). External mode requires the enclosing generation fingerprint. No automatic lookup. Bound input, isolate decoding and validate schema. See [inventory](capabilities.json) and [API](api.md).

For attachments use storage from @kibibox/jsony/storage. Supply provider.put(bytes, signal) and provider.get(id, signal), both async. Pass "reference" to parseAsync for listings or "lazy" for explicit handle.load(). The default is eager. Use await j.encodeAsync(value, CBOR) for external CBOR. External dictionary fingerprint options are unrelated. The [provider examples](https://github.com/kibibox/jsony/blob/main/examples/providers.ts) include s3(client, commands, bucket, prefix) for an application-owned SDK client. Never use untrusted IDs as URLs. See the [runnable example](../README.md).

The only core subpaths are /native, /binary, /dictionary and /storage. Use JSONY.document on the root facade for document access. Check the selected adapter profile before generating conversions. Never infer a dictionary revision or grant storage access from input. Inspect untrusted references without a provider before any authorized retrieval.
