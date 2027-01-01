<!-- FILE: packages/core/docs/graph-invariants.md -->
# Graph invariants

A graph round trip must preserve relationships as well as values. Build a
fixture with two distinct but structurally equal children, a third edge to
one of them and a back edge to the root. Check all three relationships
with strict identity comparisons after a wire round trip.

- Encode an object before resolving references back to it. Resolve anchors
  within the current document only. Reject duplicate or missing targets.
- Check Map keys, Set entries, Error causes and multiple views over a single
  buffer. Equality of bytes alone cannot establish shared backing storage.
- Keep traversal proportional to the represented graph. A small shared
  subgraph can expand exponentially when copied once per incoming edge.
- Validate the entire document before extracting a child that may refer
  to a parent. Keep contextual metadata separate from payload references.
- Snapshot plugin configuration for each operation. Exercise re-entry,
  thrown callbacks and asynchronous work after an await.

See [validation](validation.md) and [asynchronous conversion](async-conversion.md).
