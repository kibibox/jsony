<!-- FILE: packages/core/docs/plugins.md -->
# Standard JavaScript plugins

The annotated `JSONY.document` facade starts with 28 standard sync plugins and 15 async type policies active.
`JSONY.document.applyPlugins(plugins)` replaces the complete active set; restore standards
with `JSONY.document.applyPlugins(JSONY.document.defaultPlugins)`. Each top-level operation snapshots
configuration; re-entrant calls inherit that snapshot. See [facade semantics](facade.md).

Advanced low-level `js4y`/`y4js` use standard defaults independently of facade state.
Their explicit `plugins` arrays replace defaults; `plugins: []` is kernel-only.
Multiple conversion claims or restoration owners fail, never first-match wins.

Each concrete type owns one `src/plugin/Type.ts` and one colocated
`Type.test.unit.ts`. There is no generic TypedArray, Error or Collection transformer.
The only shared helper handles canonical fields and has its own colocated tests.
The explicit, frozen array in `src/plugin/index.ts` is the compatibility order:

```text
Date, RegExp, Map, Set, URL, URLSearchParams,
ArrayBuffer, SharedArrayBuffer, DataView,
Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array,
Int32Array, Uint32Array, Float32Array, Float64Array, BigInt64Array, BigUint64Array,
Error, TypeError, RangeError, ReferenceError, SyntaxError, URIError, EvalError, AggregateError
```

No dynamic discovery, registration, runtime dependencies or
Node-only default plugins exist. Recognition uses exact native prototypes;
subclasses/custom prototypes need their own plugins. In particular Buffer is not
claimed by Uint8Array and each Error subclass has one owner. Cross-realm native
instances are not promised recognition by the current-realm standard set.

## The generic seam

Legacy `JSONYPlugin {name, accepts, toJSONY}` still emits a complete self-contained
canonical document. Its local IDs are rebased. It may emit an external reference;
core restoration still refuses to materialize external payloads.

A restoring plugin additionally declares a stable `semantic` string and `create`,
and optionally `hydrate`:

```ts
interface JSONYEncodeContext { encode(value: unknown): JSONYNode }
interface JSONYDecodeContext { decode(node: JSONYNode): unknown }
// Additions to JSONYPlugin:
// semantic?: string
// toJSONY(value, context?: JSONYEncodeContext): JSONYNode
// create?(node: JSONYNode, context: JSONYDecodeContext): object
// hydrate?(value: object, node: JSONYNode, context: JSONYDecodeContext): void
```

Semantic plugins return an **object node**, with `$m.plugin` equal to their semantic
identity (e.g. `jsony:js:Date:1`), canonical child fields and no root `$m.id` of their
own. The engine reserves the source object's graph ID before invoking conversion.
`context.encode` shares that graph: Map keys, Set members, causes and backing buffers
can point to siblings/ancestors. The completed document is canonical-validated before
returning. This avoids incorrectly validating an ancestor reference as a standalone
fragment. Contextual plugins must use the provided context, not recursively call
`js4y` to serialize related children into unrelated graphs.

`$m.plugin` is this restoration protocol's opt-in marker, not a new structural type.
Unknown/disabled or ambiguous owners fail restoration; malformed markers fail too.
Consumer `$m.exact` remains independent semantic context and does not invoke factories.
The generic grammar still treats metadata as ordinary JSON. Plugin documents add no
new `$m/$a/$v` shapes. `y4json` projects the canonical representation's payload fields;
it is not native-object reconstruction. Use `y4js` for that.

Restoration indexes all IDs, creates an object, caches it, then hydrates children.
Map/Set/Error use that allocation ordering for cycles. Views create themselves after
decoding their backing buffer. A dependency cycle during *creation* rejects; a cycle
after allocation is supported. Decoding can only visit validated nodes of the current
document. Recursive callbacks across `y4js` calls are guarded and capped at 64 active
callbacks; decode recursion is bounded. Failure releases guards. Plugins are trusted
synchronous code, not sandboxed against arbitrary loops or Proxy traps.

## Representation policies

- Date uses integer epoch milliseconds within native valid range; invalid Date fails.
- RegExp stores native source/flags and nonnegative safe-integer `lastIndex`. Conversion
  never executes the expression. Restoration syntax/flag errors propagate.
- Map stores ordered key/value entry arrays; Set stores ordered values. Duplicate
  restored keys/members reject malformed representations instead of silently collapsing.
- URL/URLSearchParams store native serialization; restoration rejects noncanonical
  text. URLSearchParams retains duplicate keys and order.
- ArrayBuffer stores byte values 0–255; views encode their buffer through the shared
  context plus offset/length. Aliased buffers stay aliased after restoration, but are
  detached from the original. Multi-byte typed arrays declare native byte order;
  a different byte order rejects rather than silently changing values. Bytes preserve
  NaN payloads, signed zero and BigInt array contents without a BigInt scalar codec.
- SharedArrayBuffer is a **byte snapshot**, not a live connection to the source or an
  atomic concurrent snapshot. Quiesce writers before encoding. Sharing among restored
  views is preserved. Resizable/growable and detached storage are unsupported.
- Each Error codec retains message/name, optional defined cause, and enumerable own
  string-keyed custom details. AggregateError also retains its ordered `errors` array.
  Stack is deliberately omitted on both wire and restored object. Accessor/symbol/
  invisible custom details reject. Undefined causes/details remain unsupported scalars.
  Property descriptors and inherited-vs-own distinctions are not preserved.
- Other standard built-ins reject custom own properties rather than silently erase
  them (native typed-array index properties are expected). Native subclasses need
  explicit codecs; detection is not broad `instanceof` matching alone.

## Distinct async seam

`JSONYAsyncPlugin` has `kind: "async"`, a name and synchronous boolean `accepts`.
It supplies exactly one of `toJSONYAsync(value, context): Promise<JSONYNode>` or
`materialize(value): Promise<{ value: unknown }>` (transparent Promise fulfillment).
Async policies apply to object values; scalar conversion retains sync precedence.
Sync `JSONYPlugin.toJSONY` is unchanged; it never returns a Promise. Optional semantic
identity and synchronous create/hydrate follow the existing restoration contract.
Async outputs receive canonical validation; legacy local IDs are rebased, semantic
children share the current graph. Async conversion lives in a facade graph adapter,
not built-in-specific kernel switches.

`defaultSystemPlugins` explicitly appends these policies to `defaultJSONYPlugins`:
Blob, File, Buffer, Promise, ReadableStream, WritableStream, TransformStream, Request,
Response, CryptoKey, WebAssemblyModule, WebAssemblyMemory, WebAssemblyInstance,
WeakMap, WeakSet. Both views are frozen; there is only one active facade configuration.
Sync/async multiple claims still fail. Recognition is feature-detected and exact;
Node's native CryptoKey prototype layer is recognized without accepting arbitrary subclasses.

- Blob/File: materialize bytes and MIME; File also retains name/lastModified. Restore
  native objects synchronously. Entire payloads are materialized; use an injected
  application offload plugin for large data. No production store/resolver is supplied.
- Buffer: async visible-byte snapshot, native restoration when Buffer exists. Pooled
  backing bytes outside the view never leak. Repeated Buffer identity is preserved;
  backing-buffer/offset sharing with other views is deliberately **not** promised.
- Promise: native fulfillment is transparently enriched; rejection identity propagates.
  Pending stays pending. Promise→container cycles/shared values survive. Own string
  properties reject (including then/constructor overrides); runtime symbol bookkeeping
  is not payload. Arbitrary thenables/subclasses require an explicit application policy.
- ReadableStream: consumes remaining string/Uint8Array chunks, copies bytes and restores
  a new replay stream. Locked streams reject. Errors propagate; invalid chunks cancel
  the reader and every exit releases its lock. Prior reads cannot be detected portably:
  a disturbed stream snapshots **remaining** chunks, not original history.
- Request/Response: snapshot URL/method or status/statusText, headers and cloned body.
  Original bodies remain unread. Used/locked/errored bodies reject; opaque/error Response
  status 0 rejects. These are transport-data snapshots, not connection state or complete
  Request execution policy (credentials, mode, signal, redirect and cache are not restored).
- CryptoKey: description only (type, extractable, algorithm, usages). No exportKey call,
  secret/private bytes, live key or authority. Restoration returns a descriptive object,
  never a CryptoKey. Explicit export/import belongs to an opt-in application adapter.
- WebAssembly.Memory: current-byte/shared-flag snapshot, restored as a descriptive
  object with a copied buffer. No live Memory, growth limits or host sharing. Quiesce
  writers for shared memory; the snapshot is not atomic.
- WritableStream/TransformStream, WebAssembly.Module/Instance and WeakMap/WeakSet:
  recognized but explicitly rejected without an application capability/reference
  adapter. No invented anchors, inaccessible entries, executable code or host authority.

The [async facade context](facade.md#async-ecosystem) owns snapshots across awaits.
No cancellation framework is added; body/reader failures propagate native abort errors.
Custom adapters may offload through injected services; anchors alone never fetch,
resolve or authorize. WeakRef, FinalizationRegistry, Function, Symbol, Headers,
FormData, DOM nodes and unsupported subclasses still have no standard codec.
