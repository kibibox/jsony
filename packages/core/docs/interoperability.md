<!-- FILE: packages/core/docs/interoperability.md -->
# Annotated V1 JavaScript interoperability

The table below describes the annotated API. Compact JSONY and CBOR additionally restore scalar undefined and BigInt. See [transport interoperability](https://github.com/kibibox/jsony/blob/main/docs/interoperability.md).

Classifications describe the documented accepted subset, not arbitrary properties,
subclasses, cross-realm prototypes or user code. LOSSLESS covers values/graph topology,
not descriptors. Every default type has its own source and dedicated colocated test.
The facade starts with standards; `applyPlugins` replaces its active set. Low-level
omitted options use standards independently. Kernel-only rejection
coverage remains in `src/impl-v1/js.matrix.test.unit.ts`.

| JS type | Plugin | Classification | Default | Restores | Identity | Dedicated test / policy |
| --- | --- | --- | --- | --- | --- | --- |
| Date | DatePlugin | LOSSLESS | yes | native Date | repeated source objects | [Date.test.unit.ts](../src/plugin/Date.test.unit.ts): Valid integer epoch milliseconds; invalid Date rejects. |
| RegExp | RegExpPlugin | LOSSLESS | yes | native RegExp | repeated source objects | [RegExp.test.unit.ts](../src/plugin/RegExp.test.unit.ts): Source, flags and nonnegative safe-integer lastIndex; no execution. |
| Map | MapPlugin | LOSSLESS | yes | native Map | repeated source objects; cycles | [Map.test.unit.ts](../src/plugin/Map.test.unit.ts): Ordered keys/values, object-key identity and cycles. |
| Set | SetPlugin | LOSSLESS | yes | native Set | repeated source objects; cycles | [Set.test.unit.ts](../src/plugin/Set.test.unit.ts): Ordered members, SameValueZero and cycles. |
| URL | URLPlugin | LOSSLESS | yes | native URL | repeated source objects | [URL.test.unit.ts](../src/plugin/URL.test.unit.ts): Native canonical href, including credentials/fragment. |
| URLSearchParams | URLSearchParamsPlugin | LOSSLESS | yes | native URLSearchParams | repeated source objects | [URLSearchParams.test.unit.ts](../src/plugin/URLSearchParams.test.unit.ts): Native query serialization, duplicate keys and order. |
| ArrayBuffer | ArrayBufferPlugin | LOSSLESS | yes | native ArrayBuffer | repeated source objects | [ArrayBuffer.test.unit.ts](../src/plugin/ArrayBuffer.test.unit.ts): Exact bytes; rejects detached/resizable buffers. |
| SharedArrayBuffer | SharedArrayBufferPlugin | SEMANTICALLY_EQUIVALENT | yes | native SharedArrayBuffer | repeated source objects | [SharedArrayBuffer.test.unit.ts](../src/plugin/SharedArrayBuffer.test.unit.ts): Quiescent byte snapshot; no original concurrency connection or atomic snapshot. |
| DataView | DataViewPlugin | LOSSLESS | yes | native DataView | repeated source objects | [DataView.test.unit.ts](../src/plugin/DataView.test.unit.ts): Bytes, offset/length and shared restored backing buffer. |
| Int8Array | Int8ArrayPlugin | LOSSLESS | yes | native Int8Array | repeated source objects | [Int8Array.test.unit.ts](../src/plugin/Int8Array.test.unit.ts): Exact constructor, bytes, offset/length and shared buffer; byte-order independent. |
| Uint8Array | Uint8ArrayPlugin | LOSSLESS | yes | native Uint8Array | repeated source objects | [Uint8Array.test.unit.ts](../src/plugin/Uint8Array.test.unit.ts): Exact constructor, bytes, offset/length and shared buffer; byte-order independent. |
| Uint8ClampedArray | Uint8ClampedArrayPlugin | LOSSLESS | yes | native Uint8ClampedArray | repeated source objects | [Uint8ClampedArray.test.unit.ts](../src/plugin/Uint8ClampedArray.test.unit.ts): Exact constructor, bytes, offset/length and shared buffer; byte-order independent. |
| Int16Array | Int16ArrayPlugin | LOSSLESS | yes | native Int16Array | repeated source objects | [Int16Array.test.unit.ts](../src/plugin/Int16Array.test.unit.ts): Exact constructor, bytes, offset/length and shared buffer; native byte-order mismatch rejects. |
| Uint16Array | Uint16ArrayPlugin | LOSSLESS | yes | native Uint16Array | repeated source objects | [Uint16Array.test.unit.ts](../src/plugin/Uint16Array.test.unit.ts): Exact constructor, bytes, offset/length and shared buffer; native byte-order mismatch rejects. |
| Int32Array | Int32ArrayPlugin | LOSSLESS | yes | native Int32Array | repeated source objects | [Int32Array.test.unit.ts](../src/plugin/Int32Array.test.unit.ts): Exact constructor, bytes, offset/length and shared buffer; native byte-order mismatch rejects. |
| Uint32Array | Uint32ArrayPlugin | LOSSLESS | yes | native Uint32Array | repeated source objects | [Uint32Array.test.unit.ts](../src/plugin/Uint32Array.test.unit.ts): Exact constructor, bytes, offset/length and shared buffer; native byte-order mismatch rejects. |
| Float32Array | Float32ArrayPlugin | LOSSLESS | yes | native Float32Array | repeated source objects | [Float32Array.test.unit.ts](../src/plugin/Float32Array.test.unit.ts): Exact constructor, bytes, offset/length and shared buffer; native byte-order mismatch rejects. |
| Float64Array | Float64ArrayPlugin | LOSSLESS | yes | native Float64Array | repeated source objects | [Float64Array.test.unit.ts](../src/plugin/Float64Array.test.unit.ts): Exact constructor, bytes, offset/length and shared buffer; native byte-order mismatch rejects. |
| BigInt64Array | BigInt64ArrayPlugin | LOSSLESS | yes | native BigInt64Array | repeated source objects | [BigInt64Array.test.unit.ts](../src/plugin/BigInt64Array.test.unit.ts): Exact constructor, bytes, offset/length and shared buffer; native byte-order mismatch rejects. |
| BigUint64Array | BigUint64ArrayPlugin | LOSSLESS | yes | native BigUint64Array | repeated source objects | [BigUint64Array.test.unit.ts](../src/plugin/BigUint64Array.test.unit.ts): Exact constructor, bytes, offset/length and shared buffer; native byte-order mismatch rejects. |
| Error | ErrorPlugin | SEMANTICALLY_EQUIVALENT | yes | native Error | repeated source objects; cycles | [Error.test.unit.ts](../src/plugin/Error.test.unit.ts): Name/message, cause cycles and enumerable details; stack omitted. |
| TypeError | TypeErrorPlugin | SEMANTICALLY_EQUIVALENT | yes | native TypeError | repeated source objects; cycles | [TypeError.test.unit.ts](../src/plugin/TypeError.test.unit.ts): Name/message, cause cycles and enumerable details; stack omitted. |
| RangeError | RangeErrorPlugin | SEMANTICALLY_EQUIVALENT | yes | native RangeError | repeated source objects; cycles | [RangeError.test.unit.ts](../src/plugin/RangeError.test.unit.ts): Name/message, cause cycles and enumerable details; stack omitted. |
| ReferenceError | ReferenceErrorPlugin | SEMANTICALLY_EQUIVALENT | yes | native ReferenceError | repeated source objects; cycles | [ReferenceError.test.unit.ts](../src/plugin/ReferenceError.test.unit.ts): Name/message, cause cycles and enumerable details; stack omitted. |
| SyntaxError | SyntaxErrorPlugin | SEMANTICALLY_EQUIVALENT | yes | native SyntaxError | repeated source objects; cycles | [SyntaxError.test.unit.ts](../src/plugin/SyntaxError.test.unit.ts): Name/message, cause cycles and enumerable details; stack omitted. |
| URIError | URIErrorPlugin | SEMANTICALLY_EQUIVALENT | yes | native URIError | repeated source objects; cycles | [URIError.test.unit.ts](../src/plugin/URIError.test.unit.ts): Name/message, cause cycles and enumerable details; stack omitted. |
| EvalError | EvalErrorPlugin | SEMANTICALLY_EQUIVALENT | yes | native EvalError | repeated source objects; cycles | [EvalError.test.unit.ts](../src/plugin/EvalError.test.unit.ts): Name/message, cause cycles and enumerable details; stack omitted. |
| AggregateError | AggregateErrorPlugin | SEMANTICALLY_EQUIVALENT | yes | native AggregateError | repeated source objects; cycles | [AggregateError.test.unit.ts](../src/plugin/AggregateError.test.unit.ts): Name/message, cause cycles and enumerable details; stack omitted. Ordered errors and their identity retained. |

| Other case | Classification / actual boundary | Test or review |
| --- | --- | --- |
| JSON primitives/plain containers | LOSSLESS | [native matrix](../src/impl-v1/js.matrix.test.unit.ts), 6,500 generated JSON values |
| NaN, ±Infinity, -0 | LOSSLESS via JS wire tokens | [numeric attacks](../src/impl-v1/js.boundaries.test.unit.ts) |
| Plain graph cycles/shared containers | LOSSLESS | [topology](../src/impl-v1/graph.generated.test.unit.ts) |
| Null-prototype dictionary | SEMANTICALLY_EQUIVALENT, restores ordinary own-data object | Native matrix |
| JSONYAware / legacy plugin | SEMANTICALLY_EQUIVALENT per hook; not class restoration | [aware](../src/impl-v1/aware.aware.test.unit.ts) |
| Explicit test-only Payload wrapper for text/Blob/binary | EXTERNALIZED_REFERENCE | [offload tests](../src/impl-v1/offload.attack.test.unit.ts); no default production loader |
| Blob / File | Sync EXPLICITLY_UNSUPPORTED; async policies below | [aggregation attacks](../src/plugin/index.test.unit.ts) |
| Node Buffer | Sync EXPLICITLY_UNSUPPORTED; async visible-byte snapshot below | Uint8Array never claims Buffer |
| undefined / BigInt scalar / Symbol / Function / boxed primitives | EXPLICITLY_UNSUPPORTED | Native matrix; BigInt typed arrays encode bytes instead |
| WeakRef / FinalizationRegistry | EXPLICITLY_UNSUPPORTED | No portable lifetime snapshot |
| Headers / FormData | EXPLICITLY_UNSUPPORTED as standalone values | Headers inside Request/Response follow their codec |
| CryptoKey / WebAssembly / stream / Promise values in sync APIs | EXPLICITLY_UNSUPPORTED | Async policies below never make sync conversion asynchronous |
| DOM nodes | EXPLICITLY_UNSUPPORTED | No DOM codec or browser dependency; exact native prototype recognition cannot claim them |
| Proxy semantics | EXPLICITLY_UNSUPPORTED | Transparent ordinary proxy data may project; traps/revocation/identity are not serialized. No portable isProxy. Revoked proxy rejects. |
| Unknown classes, native subclasses and cross-realm native prototypes | EXPLICITLY_UNSUPPORTED | Exact intended prototype matching; explicit custom codec required |
| Sparse/decorated arrays, accessor/symbol/invisible ordinary fields | EXPLICITLY_UNSUPPORTED | [validation attacks](../src/contracts/validation.malformed.test.unit.ts) |
| Resizable/growable buffers, invalid Date, unusual RegExp lastIndex | EXPLICITLY_UNSUPPORTED | Dedicated tests / plugin policies |
| External references without a resolver | EXTERNALIZED_REFERENCE; core refuses materialization | [reference attacks](../src/impl-v1/references.attack.test.unit.ts) |

SharedArrayBuffer equivalence assumes writers are quiescent. Native multi-byte array
endianness is recorded and a mismatch rejects; no platform reinterpretation silently
changes values. Error stacks are deliberately absent on restored objects. Sync built-ins reject custom own
properties. Async snapshots reject own string additions; Promise rejects own
string properties. Platform-internal symbols are not treated as transport data. See [plugin policies](plugins.md).

Canonical normalization retains identity and enrichment may share nested metadata;
these APIs are not deep cloning/freezing. Standard restoration creates new native
objects and preserves internal graph aliases. Schema compaction remains a test-only
adapter format, not an additional kernel grammar. No async resolver/factory registry
or universal schema language is claimed.

## Async standard policies

All policies are enabled in the facade by default; explicit arrays replace the whole
set. Native restoration uses low-level `y4js`, whose system defaults include these
restoration callbacks. All sync methods still reject async-only inputs.

| Type / plugin | Classification | Restoration and identity | Dedicated test |
| --- | --- | --- | --- |
| Blob | ASYNC_MATERIALIZED | Native Blob; repeated object identity | [Blob](../src/plugin/Blob.test.unit.ts) |
| File | ASYNC_MATERIALIZED | Native File with name/type/lastModified; repeated identity | [File](../src/plugin/File.test.unit.ts) |
| Buffer | SEMANTICALLY_EQUIVALENT | Native Buffer where available; visible bytes/repeated object only, not backing offset/alias | [Buffer](../src/plugin/Buffer.test.unit.ts) |
| Promise | ASYNC_MATERIALIZED | Fulfilled value, not Promise; resolved graph identity/cycles | [Promise](../src/plugin/Promise.test.unit.ts) |
| ReadableStream | ASYNC_MATERIALIZED | New stream replaying remaining chunks; repeated stream identity | [ReadableStream](../src/plugin/ReadableStream.test.unit.ts) |
| Request | ASYNC_MATERIALIZED | Native transport-data snapshot; repeated identity, no execution-policy promise | [Request](../src/plugin/Request.test.unit.ts) |
| Response | ASYNC_MATERIALIZED | Native public-data snapshot; repeated identity, no connection state | [Response](../src/plugin/Response.test.unit.ts) |
| CryptoKey | ASYNC_MATERIALIZED description | Plain descriptive object; repeated identity, no key material or authority | [CryptoKey](../src/plugin/CryptoKey.test.unit.ts) |
| WebAssembly.Memory | ASYNC_MATERIALIZED snapshot | Descriptive object/copied buffer; repeated identity, no live Memory | [Memory](../src/plugin/WebAssemblyMemory.test.unit.ts) |
| WritableStream | EXPLICITLY_UNSUPPORTED by default | Application capability/reference adapter required | [WritableStream](../src/plugin/WritableStream.test.unit.ts) |
| TransformStream | EXPLICITLY_UNSUPPORTED by default | Application capability/reference adapter required | [TransformStream](../src/plugin/TransformStream.test.unit.ts) |
| WebAssembly.Module | EXPLICITLY_UNSUPPORTED by default | No portable byte extraction; application artifact/reference required | [Module](../src/plugin/WebAssemblyModule.test.unit.ts) |
| WebAssembly.Instance | EXPLICITLY_UNSUPPORTED by default | Host imports/functions never serialized | [Instance](../src/plugin/WebAssemblyInstance.test.unit.ts) |
| WeakMap | EXPLICITLY_UNSUPPORTED by default | No fake enumeration; application reference adapter required | [WeakMap](../src/plugin/WeakMap.test.unit.ts) |
| WeakSet | EXPLICITLY_UNSUPPORTED by default | No fake enumeration; application reference adapter required | [WeakSet](../src/plugin/WeakSet.test.unit.ts) |

Injected test-only adapters demonstrate EXTERNALIZED_REFERENCE/CAPABILITY_REFERENCE
without inventing global anchors or storage. These classifications describe application
adapters, not built-in authority transfer. See [consumption/security policies](plugins.md).
