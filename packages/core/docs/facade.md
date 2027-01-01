<!-- FILE: packages/core/docs/facade.md -->
# Document API

`JSONY.document` provides access to the annotated document model when an application needs to inspect, transform or preserve serialization metadata.

```js
import { JSONY } from "@kibibox/jsony";

const document = JSONY.enrich({ created: new Date(42) });
const text = JSONY.document.stringify(document);
const restoredDocument = JSONY.document.parse(text);
console.log(restoredDocument.created.milliseconds.$v); // 42
```

The [root API](api.md) restores values. For example, `JSONY.parse(JSONY.stringify(42))` returns `42`.
By contrast, `JSONY.document.parse("42")` returns `{"$m":{"type":"number"},"$v":42}`.

Existing applications importing the deprecated alias `JSONYDocument` can continue using it. New code can access the same document API through `JSONY.document`.

## Methods and defaults

The direct methods `JSONY.enrich`, `JSONY.plain`, `JSONY.simplify`, `JSONY.asyncEnrich` and `JSONY.asyncStringify` are the same functions as their document counterparts. They use the document plugin configuration. Compact operations and codecs returned by `JSONY.create` keep their own configuration.

`JSONY.document` is a frozen namespace-like constant, not a class or mutable service.

```ts
JSONY.document.parse(value: string): JSONYNode
JSONY.document.enrich(value: unknown): JSONYNode
JSONY.document.plain(value: unknown): JSONValue
JSONY.document.stringify(value: unknown): string
JSONY.document.simplify(value: unknown): string
JSONY.document.asyncEnrich(value: unknown): Promise<JSONYNode>
JSONY.document.asyncStringify(value: unknown): Promise<string>
JSONY.document.applyPlugins(plugins: readonly JSONYSystemPlugin[]): void
JSONY.document.defaultPlugins: readonly JSONYSystemPlugin[]
```

`parse` accepts serialized JSON/JSONY text, validates claimed canonical documents and
never falls back after malformed `$m`. `enrich` accepts data: `enrich("John")` is the
string value, whereas `parse('"John"')` reads serialized text. JSON trees annotate;
canonical JSONY validates and retains identity/metadata; supported JS uses plugins.
Shared/cyclic JS containers retain graph identity rather than expand into JSON trees.

Every facade operation accepting JSON data also accepts canonical JSONY. Dedicated
low-level directional converters retain their precise domains: `json4y` is strict
JSON→JSONY, not a generic ingress API. `normalizeJSONY`, projection and facade ingress
are the choices for already-canonical input.

`plain` strips context through strict canonical projection; `simplify` serializes
that plain result. Local/external references and non-JSON extended values cannot
project and fail without removing properties/items. Plugin payload fields can project
when otherwise JSON-compatible (e.g. Date's epoch-millisecond representation);
projection is not native-object restoration. Use explicit low-level `y4js` for native
restoration and provide the matching custom plugin set when needed.

`stringify` preserves canonical context. `parse(stringify(y))` retains canonical
structure and metadata. Unlike native JSON.stringify, facade text output emits valid
JSON `-0` tokens for negative zero, including metadata. This is necessary to retain
wire laws.
JSON trees use JSON number semantics, while JS graphs use the existing graph encoder.
Repeated references are a graph, not a JSON tree: faithful plain projection rejects
references rather than duplicating or erasing identity silently.

## Controlled active configuration

Initially the facade uses the frozen `defaultSystemPlugins` array exposed as
`JSONY.document.defaultPlugins`; the ordering is not duplicated. `applyPlugins` replaces the
whole active set. `[]` disables defaults. Restore with
`applyPlugins(JSONY.document.defaultPlugins)`. The array and plugin configuration records are
copied/frozen, including prototype-defined callback slots. Invalid replacement fails
without changing the active set. Callback closure state/privately captured resources
remain trusted application code; copying configuration is not cloning arbitrary
objects or sandboxing callbacks.

Active state is internal to this loaded module instance. Every top-level facade
operation captures it. Re-entrant facade calls from a plugin/JSONYAware inherit the
outer snapshot; applying new configuration during traversal affects only later
independent top-level calls. Failure releases the operation snapshot. Defaults and
facade methods are frozen, method identities are stable, and there is no public
active-array mutation surface.

Low-level `js4y`/`y4js` retain their explicit `JSONYOptions`; their omitted-option
standard defaults are independent of facade reconfiguration. Parsing serialized
canonical representations validates data; it does not invoke native restoration.

## Graph and freeze boundaries

Cycles/shared identity remain critical: object/array/Map/Set loops, repeated plugin
objects, Error causes, and shared backing buffers survive canonical wire transport
and native restoration. Unsupported recursive hooks fail boundedly; malformed local
references and duplicate IDs fail deterministically. External resolution, production
storage and universal schemas remain application-owned.

Generic V1 is frozen. Kernel changes require real consumer evidence reduced to a
lowest-layer deterministic regression. Prefer plugins/adapters/facade fixes when
sufficient; freeze does not prohibit evidence-driven bug or compatibility fixes.

## Async ecosystem

`asyncEnrich` accepts the same synchronous inputs and additionally materializes values
through distinct async plugins. `asyncStringify` serializes that result with the same
negative-zero-preserving wire writer. Existing five data methods remain synchronous.
There is no async parse/plain/simplify or asynchronous restoration API.

The facade's single active set starts with 28 sync plugins plus 15 async type policies.
`applyPlugins` replaces that entire set, including `[]`; frozen defaults restore it.
Low-level `js4y` keeps its 28 sync defaults. `y4js` restores completed async snapshots
using synchronous `create`/`hydrate` callbacks from the system defaults. Explicit
low-level options still replace defaults and remain independent of facade state.

Each async operation captures configuration at entry, before any await. Synchronous
callback re-entry inherits it. **After await, use the supplied `context.enrich` or
`context.stringify`** for nested documents belonging to the operation. Direct public
facade calls after await are independent operations; portable ES2022 cannot infer
ambient async ownership. This explicit boundary isolates 100 overlapping operations
without AsyncLocalStorage, Zone patches or platform dependencies.

`context.encode` attaches a child to the current graph synchronously; returned
fragments can still be pending and must be embedded rather than inspected. Semantic
plugins encode related children this way to preserve parent/shared identities.
`context.enrich` returns a complete separate document with independent local IDs but
the same configuration snapshot and recursion guards. Contexts close when callbacks
finish. Custom callbacks are trusted code: arbitrary never-settling Promises/loops
are not timed out or sandboxed. Arbitrary thenables are not a supported codec.

See [plugin policies](plugins.md), [interoperability](interoperability.md) and the
[async guide](async-conversion.md) for consumption, capability and identity limits.
