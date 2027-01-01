<!-- FILE: packages/core/docs/corpus.md -->
# Corpus boundaries

Generic JSONY V1 is frozen. Every discovered bug needs a lowest-layer deterministic
regression. Kernel changes require real consumer evidence that a plugin, adapter or
facade cannot solve cleanly. This permits evidence-driven fixes, not speculative growth.

Run `npm run test:unit`, `typecheck`, `build`, `lint` and `check:files` in this package.
Tests coexist with their production owners; `*.test.unit.ts` and `*test-support.ts`
are excluded from dist. Tests need no browser, database, network, sleeps or external
fixtures. Fixed seeds/path diagnostics reproduce generated failures; graph assertions
check topology/identity rather than only value equality.

## Schema boundary

The public JSONY Schema vocabulary is Draft 2020-12 plus descriptive `x-jsony`
assertions; see [schema](schema.md). Schema metadata does not legalize raw descendants
beneath `$m`. Canonical ingress still rejects unexplained hybrids. The deprecated
test-only compact-schema language/expander has been removed; no production schema
resolver, expansion language or generated metadata is installed.

## Offload and factory probes

[src/impl-v1/offload.test-support.ts](../src/impl-v1/offload.test-support.ts) uses an
in-memory store and explicit Payload wrapper. Anchors identify only; loading, integrity
checks and semantic matching belong to the adapter. Reference size is independent of
payload size; metadata operations never materialize payloads. External references
remain unresolved by core. Blob/File require explicit async facade conversion;
ArrayBuffer and typed arrays have standard codecs.

Generic factories driven by `$m.exact` remain deferred. Native restoration uses the
[semantic plugin create/hydrate seam](plugins.md), including cycles/shared buffers.
Test-only factories do not define a production registry or storage framework.

## Regression coverage

See [validation](validation.md), [plugin boundaries](plugin-boundaries.md) and
[graph invariants](graph-invariants.md) for test strategies. See [interoperability](interoperability.md)
for supported values and [performance](performance.md) for reproducible measurements.
