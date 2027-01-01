<!-- FILE: packages/core/docs/hypotheses.md -->
# Local working context: `$m.hypotheses`

JSONY lets contextual knowledge follow the value. `$m.hypotheses` is heterogeneous
local working context attached to a JSONY value. It is metadata, not checked
application data or authority.

- JSON: checked/current data used by the application. JSONY itself does not verify
  that application claims are factually true.
- JSONY metadata: context attached to data.
- `$m.hypotheses`: local working context for this particular value.
- External storage: durable/shared knowledge
  addressable independently of this value.

Object, array, primitive and reference nodes can carry hypotheses wherever `$m` is
legal. Prefer the smallest relevant node. Root context is appropriate only when it
concerns the root, not as a dumping ground for a page-wide reasoning log.

```ts
import { JSONY, withJSONYMeta } from "@kibibox/jsony";

const field = withJSONYMeta(JSONY.document.enrich("Search"), {
  hypotheses: [
    "probably global documentation search",
    { related: "urn:example:concept:search-input" },
  ],
});
JSONY.document.plain(field); // "Search"
JSONY.document.parse(JSONY.document.stringify(field)); // context retained
```

## Contract and safety

`JSONYMeta` declares `readonly hypotheses?: JSONValue`. No mandatory array, universal
hypothesis object, confidence, timestamp, source, evidence, author or status exists.
Finite numbers (including signed zero), strings, booleans, null, dense arrays and
ordinary JSON objects are accepted. Omission differs from explicit null. Undefined,
nonfinite numbers, functions, symbols, capabilities, accessors, exotic objects,
metadata cycles and excessive depth reject under the existing metadata rules.
No getter is invoked merely to validate an ordinary object's properties.

Hypotheses cannot override structural type, exact semantics, `$m.permissions`, schema
validation or checked payload fields. Permission-looking objects and authority-looking
URNs remain inert data. JSONY does not fetch, execute, grant authority or promote
hypotheses into trusted state. Applications that interpret context own their policy.

## References and annotated-looking values

Metadata remains **ordinary JSON**, not a second recursively interpreted JSONY document.
Opaque URNs/URLs and JSON-compatible reference descriptors are preserved without parsing
or resolution. Even an object shaped like `{$m:{type:"reference",local:true},$v:"x"}`
inside hypotheses is inert metadata: it does not reference an enclosing anchor, satisfy
a dangling payload reference, or participate in anchor allocation. Likewise a nested
JSONY-shaped annotated value is carried as ordinary JSON, not canonical-validated as a
separate document. Consumers may explicitly validate such a document before using it.
There is no new reference system or product-specific URN parser.

Actual canonical payload references retain existing document scope and dangling/duplicate
anchor rejection. To annotate a child containing parent references, construct the new
metadata on that child and validate the **complete document**. Validating that detached
child with `withJSONYMeta` correctly fails if its local references are now dangling.

## Projection, ownership and merging

`plain` strips hypotheses with other metadata; `simplify` serializes that plain
projection. Existing projection errors for graphs/references/extended numbers remain.
Canonical stringify/parse preserves context, including signed zero. Unknown consumers
can carry it unchanged without understanding it; projecting to plain data intentionally
loses it.

Existing ownership rules are unchanged: normalization/enrich may return canonical input
by identity; `withJSONYMeta` copies the node and metadata container **shallowly**. It never
mutates caller data, but nested context remains shared. Caller mutation therefore remains
visible through that reference. Use immutable ownership or `JSONY.document.parse(JSONY.document.stringify(x))`
for a detached wire copy. Do not infer deep immutability from readonly TypeScript fields.

Repeated equal metadata is accepted; incompatible collisions reject. No prose
normalization, array union, semantic deduplication or automatic conflict resolution occurs.

## Consumers and boundaries

Editors should display context separately and preserve it on compatible edits.

No `x-jsony.hypotheses` keyword is added. Hypotheses do not define checked schema semantics;
ordinary schema validation remains independent. No kernel/traversal changes are required.

Applications control external reads, retention and size budgets. JSONY never resolves these references automatically.

See [context ownership](context-ownership.md) for graph and consumer checks.
