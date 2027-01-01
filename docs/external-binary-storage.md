<!-- FILE: docs/external-binary-storage.md -->
# Binary storage

Use [the complete example](../README.md) to start. The optional ESM entry exports `storage`, `StorageError` and the TypeScript contracts `BinaryProvider`, `BinaryReference`, `BinaryValue`, `BinaryHandle`, `StorageOptions`, `Retrieval` and `StorageCode`. Restored documents have type unknown. Validate your schema and narrow handles before calling load.

## Choose a write policy

| Policy | Behavior |
|---|---|
| embed | Use the regular compact rules. Default without a provider. |
| threshold | Externalize eligible values strictly above threshold in bytes. Default with a provider, threshold 8192. |
| external | Externalize every eligible value, including empty buffers. |

The policy controls writes. The read mode controls downloads. A sync stringify that would need a write fails with ASYNC_REQUIRED. Sync parse accepts embedded content or an explicit second argument "reference". Eager sync reads of external records fail. Without a provider, operations requiring I/O fail with PROVIDER_REQUIRED. Existing JSONY, JSONY.document and adapter methods never look up storage providers. The separate JSONY.asyncEncode method uses platform materialization plugins. Storage uses compact synchronous semantic plugins and queues provider operations separately.

## Choose a read policy

Pass "eager" (default), "reference" or "lazy" as the last argument to parseAsync, decodeDocumentAsync or decodeAsync. A reference is frozen data with id, byteLength, kind and sometimes a document-local group. Lazy adds load(), with no getter I/O. Concurrent calls on a handle share a promise. Success stays cached for its lifetime. Failure allows a fresh call unless its signal is aborted. Separate handles share concurrent reads of one ID within a parse. Eager downloads once per ID. Independent values receive separate mutable buffers even when content IDs coincide. Shared graph nodes preserve object identity. Custom plugins must support the selected mode.

Use compact options under `compact` for text or annotated methods. Binary calls take the configured matching adapter as the second argument and use its notation, dictionary, limits and plugins. Keep the same core installation. Annotated encodeDocumentAsync and decodeDocumentAsync support the V1 subset. Compact-only BigInt and undefined cannot be expanded into V1.

```js
import { storage } from "@kibibox/jsony/storage";
import { CBOR } from "@kibibox/jsony-cbor";
import { MessagePack } from "@kibibox/jsony-msgpack";
import { BSON } from "@kibibox/jsony-bson";
import { memory } from "./examples/providers.ts";

const provider = memory(true);
const j = storage({ policy: "external", provider });
for (const codec of [CBOR, MessagePack, BSON]) {
  const bytes = await j.encodeAsync([Uint8Array.of(1), Uint8Array.of(1)], codec);
  const [a, b] = await j.decodeAsync(bytes, codec);
  if (a === b || b[0] !== 1 || provider.objects.size !== 1) throw Error();
}
```

## Bytes, limits and trust

Eligible values are ordinary ArrayBuffers, standard fixed-width typed arrays through Float64Array and BigUint64Array, DataView and Node Buffer on ArrayBuffer storage. External values represent bytes and kind only. Do not attach custom properties to views. External partial views copy only their visible range and restore at offset zero, independently even when ranges overlap. Full views over one backing share a storage group. A separately included backing itself exposes all its bytes. Embedded partial views still require an explicit copy or views "full", which can expose unrelated data. Buffer needs a Node runtime and externalization. SharedArrayBuffer follows existing embedded rules. Use ordinary fixed storage, without resizing or concurrent writes.

Budget the document separately before parsing. Compact checks depth and data descriptors. Binary adapters check input size before unpack and apply semantic limits after physical decoding. The external limits apply to declared logical bytes and object counts during graph preparation before each external allocation or snapshot. Defaults are 256 MiB cumulative and 1,024 objects, including distinct full views. Eager retrieval allocates destination storage before downloads. Writes snapshot eligible bytes before awaiting. Concurrency bounds active calls, not total snapshots. Providers must cap actual response sizes before buffering them. A provider returning the wrong length causes LENGTH after allocation. There is no built-in streaming or Base64 parser in this entry.

Treat a document as a request to read IDs within a namespace. Validate provenance before eager retrieval. Use reference mode for inspection. Authenticate the document and authorize every ID inside the provider. An ID is opaque, never a path or URL. Matching byte length or SHA-256 alone cannot establish authorization, authenticity or which compatible typed view was intended. Validate kinds in the application schema.

## Operations and recovery

The provider implements async put(bytes, signal) returning a stable nonempty string of up to 1,024 characters and get(id, signal) returning Uint8Array. Keep mappings immutable. Use maxObjects, maxBytes, concurrency (1 to 256, default 4) and signal. Cancellation is cooperative. In-flight work must settle. Create a new instance for a new signal. Failed writes return no document. Inspect StorageError.code and written for acknowledged IDs. Reconcile unknown write outcomes with your provider. Do not delete shared objects automatically. Retry whole writes only with an appropriate idempotency policy. No distributed transaction is implied.

Provider exceptions become UPLOAD or DOWNLOAD. Providers may throw StorageError with MISSING or INTEGRITY. Other codes include INVALID_OPTIONS, INVALID_REFERENCE, LIMIT, TRANSPORT and ABORTED. Grammar and physical codec errors may still be TypeErrors. Avoid logging IDs or complete documents.

## Providers

Run `npm run test:storage` after building. The [Node examples](../examples/providers.ts) expose memory(), memory(true) for content addressing, filesystem(privateDirectory) for restart-safe persistence, and s3(client, commands, bucket, prefix). The filesystem directory must be private and trusted. Only lowercase SHA-256 hex keys reach paths. Atomic hard links require local filesystem support. Existing content is verified. The memory provider is for tests only.

For S3 supply an application-configured client, endpoint, credentials and tenant prefix. Pass the SDK module as commands. The [AWS SDK v3 command examples](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/javascript_s3_code_examples.html) describe client setup. The adapter uses PutObjectCommand, GetObjectCommand, abortSignal, SHA-256 keys and response verification. Missing keys map to MISSING. Set response limits and retention separately. Use stable keys instead of signed URLs. Tests inject mock commands only.

The [IndexedDB example](../examples/indexeddb.ts) uses a caller-selected database and waits for transaction completion. Close it after the last load. Browser storage is local to the origin and subject to quota and eviction.

## External reference V1

The default compact representation of a single external value is

```json
{"$m":{"type":"object","plugin":"jsony:external:1","binary":{"kind":"Uint8Array","byteLength":8193,"id":"1"}}}
```

The provider owns the opaque ID for as long as any document needs it. The byte length counts visible bytes, including zero, and must align with the element width. The optional positive integer `binary.group` links full views to one backing within this document. Members must agree on ID and length. Equal IDs alone do not imply shared memory. An outer metadata ID and local references preserve repeated objects. Repetitions count once against the logical budget. Distinct objects count separately even with identical bytes.

Crossing the threshold can change view reconstruction. An embedded full-backing view retains its offset. An external slice starts at zero and loses overlap with neighboring views. Treat uploaded snapshots and provider responses as immutable during transfer. Loaded values remain mutable, including the result of subsequent loads on the same handle. A failed download does not trigger automatic retry. Use a new operation for eager retry. Provider examples illustrate the interface and require independent access control, quotas, recovery and retention design for production.
