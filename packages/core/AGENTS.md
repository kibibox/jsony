<!-- FILE: packages/core/AGENTS.md -->
# JSONY

- Keep core standalone and runtime-dependency-free: no application contracts,
  framework, database, browser, server or repository runtime imports.
- Preserve canonical `$m`/`$a`/`$v` grammar. Reserve every `$`-prefixed application
  property at every depth; no escaping or hybrid JSON/JSONY nodes.
- `$m` is ordinary JSON, never recursively JSONY-annotated. Core metadata keys are
  reserved; incompatible metadata collisions fail.
- Preserve `y4json(json4y(x)) = x` for every accepted JSON value.
- Validate extension output. Plugins cannot redefine structural grammar.
- Anchors identify only. External resolution, security and storage stay outside
  core; only document-local graph references resolve inside the engine.
- Every public concept must make sense in a standalone open-source JSONY package.

- V1 kernel is frozen. Changes require real consumer evidence and a lowest-layer
  deterministic regression; prefer plugins/adapters/facade when sufficient.
  See [corpus boundaries](docs/corpus.md).
- Standard plugins use one concrete JS type → one plugin source file → one
  colocated dedicated unit-test file.
- Rich JS types belong in plugins. Omitted plugins use the explicit frozen standard
  order; `plugins: []` is kernel-only. Explicit sets replace defaults; ambiguity fails.
  Keep conversion/restoration seams generic. See [plugins](docs/plugins.md).
- `JSONY` is the primary facade: JSON data acceptance also accepts canonical JSONY.
  Standards are active by default; `applyPlugins` replaces the active set. Every
  top-level operation snapshots it, including re-entrant calls. Low-level APIs stay explicit.
- Preserve cycle/shared-reference identity.
- Keep sync facade methods synchronous. Async support uses only `asyncEnrich` /
  `asyncStringify`; snapshot configuration across awaits. Nested post-await work uses
  operation-bound context methods, never ambient async state. Capability codecs must
  not fabricate transferable authority or export secret/private keys by default.
- JSONY Schema is ordinary Draft 2020-12 plus minimal descriptive JSONY assertions.
  Optional `editor` is opaque semantic editor identity under `urn:fixto.live:jsony-editor:`;
  no implementation names, callbacks or authority. Unknown valid URNs are accepted.
  Removing every editor annotation must preserve the valid-value set exactly.
  Schema declares desired authoring intent; UI environments own implementations.
  Full validation belongs above core;
  see [schema](docs/schema.md). Schema does not relax canonical grammar.

- `$m.hypotheses` is opaque heterogeneous local working context, ordinary JSON
  metadata, never checked data or authority. No universal ontology or implicit resolution.

## Release entries

Keep JSONY.parse for value restoration and JSONY.document.parse for documents. The native entry restores values
and accepts operation-local options. Test both entries against the packed
artifact. Edit the repository README and SECURITY sources, then regenerate
the package copies and review the declaration snapshot as described in
[Contributing](../../CONTRIBUTING.md).
