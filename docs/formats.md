# Binary profiles and compatibility

Install from npm using [CBOR](https://www.npmjs.com/package/@kibibox/jsony-cbor), [MessagePack](https://www.npmjs.com/package/@kibibox/jsony-msgpack) or [BSON](https://www.npmjs.com/package/@kibibox/jsony-bson).

Each package exports an immutable default codec and a create(options) factory. CBOR, MessagePack and BSON all implement BinaryCodec from @kibibox/jsony/binary. Inspect id, version and capabilities without probing application values. encode accepts unknown and returns Uint8Array. decode accepts Uint8Array and returns unknown. encodeDocument and decodeDocument retain compatible annotations. Options include prefix or keys, plugins, views, dictionary, registry, external and limits. Apply asyncEncode on a configured compact instance, then annotate and encodeDocument for supported materialized documents. No implicit asynchronous operations.

The root import has zero runtime dependencies and never loads this transport layer. Binary codecs call the same compact projection and graph resolver. A prepared dictionary is optional. On ordinary reads the physical traversal can return checked plain objects directly. On enriched reads the annotated resolver restores identities and invokes registered callbacks.

## Profile 1

Default ordinary string-key documents use each underlying standard directly. The reserved map with only $J identifies a profiled item. Its value is a four-element array of profile discriminator, notation, identity and body. Profile 1 uses 1 for CBOR, 2 for MessagePack and 3 for BSON. Incompatible revisions require new discriminators. Notation is null for default, the selected prefix otherwise, or three comma-separated names in meta, value, array order. Commas are disallowed in keys. Identity is null without a dictionary, the 32-byte digest in portable mode or false for external mode. The wrapper is required for custom notation, dictionaries and BSON non-document roots. It is independent of the compact control fields. Independent unframed data can overlap across formats. Always store the chosen codec explicitly.

Dictionary IDs apply to application keys and plugin payload fields. Structural keys and the complete metadata subtree stay literal. CBOR and MessagePack use true unsigned map keys. A numeric string remains a string when unknown. JS Map entries remain plugin data. Object.keys order, including ECMAScript array-index ordering, is retained. The writers promise stable traversal under pinned implementations and inputs. Do not use this as a canonical signing format.

| Value | CBOR | MessagePack | BSON |
|---|---|---|---|
| null, boolean, well-formed text, finite numbers | Native | Native | Native, root wrapper as needed |
| Dense lists and string-keyed objects | Native | Native | Root array wrapped |
| Undefined, BigInt | Native undefined, tags 2/3 | Metadata | Metadata |
| Negative zero | Metadata | Metadata | Metadata |
| NaN and infinities | Native | Metadata | Metadata |
| Date, URL, RegExp, Set, Map, errors | Metadata | Metadata | Metadata |
| Typed arrays, views, fixed buffers | Metadata and bytes | Metadata and bytes | Metadata and subtype 0 |
| Sharing and cycles | Local IDs | Local IDs | Local IDs |
| Custom types | Trusted plugins | Trusted plugins | Trusted plugins |
| Streams and other async values | Explicit materialization | Explicit materialization | Explicit materialization |
| Invalid Date, sparse slots, unknown classes | Unsupported | Unsupported | Unsupported |

Null-prototype records restore as ordinary objects with own data properties. Dates use versioned millisecond payloads. Binary encoding copies bytes. The compact and binary writers reject partial views by default. For trusted full backing preservation, pass views "full" and account for all underlying bytes. This can reveal adjacent bytes and amplify memory. Copy the selected range into a new Uint8Array for isolation. Raw Node Buffer is a platform materialization policy. A Buffer containing encoded input is accepted by every decoder. Annotated legacy operations may preserve full backing.

## Codec boundaries

* CBOR uses cborg 7.0.1. See [CBOR details](binary.md). The sequence API is for bounded complete inputs. A separate standard reader sees plugin maps. Unknown semantic tags are rejected.
* MessagePack uses msgpackr 2.1.5 with record extensions and structured cloning disabled, variable map sizes, copied output and Map decoding. A frame check rejects extension types, trailing data, malformed UTF-8, duplicate map keys and unexpected key types before unpacking. The supported dictionary profile uses unsigned fixint, uint8, uint16 or uint32 keys. MessagePack timestamps, record dictionaries and arbitrary extensions are outside the profile. Generic @msgpack/msgpack does not preserve the integer/string map distinction in its default object mapping.
* BSON uses MongoDB bson 8.0.0. No server is required. Plain int32 and double values, strings, booleans, null, embedded documents, arrays, valid date inputs and generic binary are supported. The writer uses compact metadata for Date and BigInt. Int64, ObjectId, Decimal128, code and nonzero binary subtypes are excluded. Field names containing NUL are rejected, including known names. A leading tilde is doubled, _bsontype becomes ~!b and IDs use ~ followed by lowercase base 36. These are string keys. External BSON must follow the escape rules. A structural pass checks declared sizes, field uniqueness and array indices. Database-level key restrictions are the application's responsibility.

## Limits

BinaryOptions.limits can lower bytes (16 MiB), depth (512 physical levels), nodes (2,000,000 visits), collection (1,000,000 members), references (500,000), keyLength (65,535 UTF-16 units) and binary (16 MiB per payload). Compact semantics retain their 256-level bound. CBOR bignum magnitudes have a separate 64 KiB limit. Input byte checks precede decoding. Other checks can follow allocation by the underlying implementation. Metadata contributes to node and depth budgets. Bound compressed input and expanded memory separately and isolate hostile workloads. No codec loads code or resolves dictionaries from the network.

## Dependencies and redistribution

See the [current license status](../README.md#license). CBOR requires cborg (Apache-2.0), MessagePack requires msgpackr (MIT, optional native msgpackr-extract), BSON requires bson (Apache-2.0). Preserve applicable license texts, attribution, change indications and NOTICE obligations. See [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0), [MessagePack implementation](https://github.com/kriszyp/msgpackr), [BSON implementation](https://github.com/mongodb/js-bson) and [CBOR implementation](https://github.com/rvagg/cborg). Browser bundlers should include relevant notices. Independent readers and benchmark dependencies are development-only.
