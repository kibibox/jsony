<!-- FILE: packages/core/docs/async-conversion.md -->
# Asynchronous document conversion

See the [facade](facade.md), [plugin contract](plugins.md) and [interoperability matrix](interoperability.md).

Two document operations accept asynchronous plugins:
`asyncEnrich(value: unknown): Promise<JSONYNode>` and
`asyncStringify(value: unknown): Promise<string>`.
All original methods and sync plugin callback signatures remain synchronous.
`JSONYAsyncPlugin` is separate: synchronous boolean recognition plus async canonical
conversion or transparent materialization. Semantic ownership/restoration reuse the
existing grammar and create/hydrate seam. One active facade configuration owns the
frozen default plugin set. Explicit configuration replaces the whole set.

Operation-bound context methods were explicitly selected for portability. Entry
snapshots survive arbitrary awaits; post-await `context.enrich/stringify` inherits
configuration. Ordinary public calls after await are independent operations. Tests
suspend 10, 32 and 100 operations, replace configurations, resume in reverse order,
and assert each nested custom codec still uses its own entry snapshot.

The async graph adapter assembles fragments, queues materialization, resolves aliases,
then validates the completed canonical document. It does not replay user callbacks
or switch on built-in types. Promise→object/array/Map/Set loops, shared async objects,
legacy local IDs and sync typed-view backing buffers retain topology. Contexts close
when callbacks complete; recursion and depth are bounded. Pending native Promises
remain pending; arbitrary user loops/thenable internals are not sandboxed or timed out.

## Type policies and security

- Blob/File restore native bytes/MIME/name/lastModified; File never falls through Blob.
- Buffer preserves visible bytes/repeated object identity, not pooled backing aliases;
  a regression proves unrelated pool bytes never enter JSONY. No Node import is used.
- Promise materializes native fulfillment; rejects retain error identity. Thenable
  getters are never invoked for discovery. Arbitrary thenables are unsupported.
- ReadableStream consumes remaining chunks and restores a replay stream. Lock/error,
  cancellation and partially read cases are explicit; there is no portable disturbed
  flag and no claim to reconstruct already consumed history.
- Request/Response clone bodies, preserve public transport fields and leave originals
  unread. Used/locked/error bodies reject; no fetch occurs. Connection/execution policy
  is not reconstructed. Abort errors propagate normally.
- CryptoKey is a descriptive snapshot, never a restored key. Tests inspect secret and
  private-key representations and prohibit exportKey calls; no key material leaks.
- WebAssembly.Memory returns a copied-buffer description, not live executable memory;
  shared writers must be quiescent. Module/Instance and writable/transform streams
  require application reference adapters and never serialize host executable authority.
- WeakMap/WeakSet are recognized and explicitly rejected by default; injected reference
  adapters are tested. No inaccessible entries are fabricated or enumerated.


Deliberately unsupported: automatic live capability transfer, thenables, cross-realm
native recognition, arbitrary subclasses, opaque Response status 0, automatic storage/
resolution/cancellation, asynchronous document restoration and Buffer backing-pool sharing.
Payload materialization can be large; application offload adapters are explicit.
