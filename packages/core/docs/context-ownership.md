<!-- FILE: packages/core/docs/context-ownership.md -->
# Context ownership

`JSONYMeta` accepts `readonly hypotheses?: JSONValue`. See [hypotheses](hypotheses.md) for usage.

Accepted: absent, null, finite numbers/signed zero, booleans, strings, dense arrays,
plain objects, heterogeneous combinations, opaque URNs/URLs and JSON-compatible
annotated/reference-shaped values. Metadata is ordinary JSON: nested reference-shaped
objects are **inert**, not links into the surrounding graph and not recursively validated
as canonical nodes. An actual payload reference still requires valid document scope.
This preserves V1 rather than introducing a second reference mechanism.

Plain/simplify strip context; canonical parse/stringify preserve it. No permission,
exact-type, authority, checked-field or schema assertion is granted by hypothesis content.
For example `urn:example:concept:search-input` and a second example
`urn:example:other:concept:search-input` are both opaque strings; neither syntax is standardized
or parsed by JSONY. Hostile identifier spellings and keys remain data.

## Ownership and graph findings

Normalizing/enriching canonical input retains identity. `withJSONYMeta` shallow-copies
node/metadata containers and never mutates caller data; nested arrays/objects remain
shared, as before. Mutating caller-owned context therefore changes that shared context.
Wire round trips detach it.
No new deep-copy promise was introduced. Equal structural metadata is accepted, unequal
collisions reject; there is no array union or semantic prose deduplication.

Self/mutual cycles, shared objects, parent-pointing arrays, Map/Set cycles and shared
ArrayBuffer views restore identity with hypotheses on every encoded node, including
reference nodes. Graph documents must be validated whole: detached children referencing
parents correctly fail. Contextual anchors neither satisfy dangling payload references
nor collide with real document anchors. Shared canonical object instances retain existing
in-memory restoration identity; portable graph identity must use actual anchors.

Malformed metadata, functions, symbols, nonfinite numbers, undefined, sparse arrays,
exotic capabilities, accessors, hidden properties and cycles reject. Getter counters stay
zero. Existing 256-node depth guards remain; no product-specific hypothesis size budget.
Frozen inputs survive repeated conversion without mutation. Plugin/JSONYAware
preserve context without special interpretation.

## Consumer checks

For an editor, switch between the data view and canonical text repeatedly.
Check that a compatible edit retains metadata and that the data projection
remains unchanged when only hypotheses change. Use a detached snapshot
to prevent edits from mutating the original. Transport canonical text
when the next consumer must retain context it does not understand.
