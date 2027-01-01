<!-- FILE: packages/core/docs/integration.md -->
# Application integration (outside the engine)

JSONY is a standalone semantic transfer engine. Applications choose their boundary
policies; the library does not require JSONY persistence or define database models.
Clean native records and API representations can differ. Domain adapters add useful
context when converting records for transfer, without mechanically annotating storage.

Metadata such as permissions, schema anchors and query/list information belongs to
its consuming subsystem. JSONY transports ordinary JSON in `$m`; it does not evaluate
policy, implement a schema language or define pagination. Collection and element
metadata are independent. Transported permission claims confer no server authority.

An adapter can map existing envelope metadata into `$m` and retain domain identity
in application fields or documented semantic metadata. Never put durable resource
identity in `$m.id`: it is reserved for ephemeral graph-local identity. Existing
`$`-prefixed domain fields require explicit translation before conversion; `json4y`
rejects them rather than silently stripping them.

Compact/plain descendants require an explicit schema/extension adapter that produces
valid canonical JSONY for the engine. A schema anchor alone does not make raw children
canonical. Plain `json4y` remains fully explicit; unexplained hybrids remain invalid.
See [schema corpus boundaries](corpus.md) for the test-only adapter seam.

Detached payloads may use JSONY reference/context manifests alongside native bytes.
Applications own the association, integrity verification, storage, resolution, access
control and cache policy. An anchor identifies; it never grants access or causes the
engine to fetch data. Third-party protocols may use an adapter to their required form.

Integration should preserve existing contracts until their owners deliberately migrate
them. No database, application, schema or storage runtime is supplied by this guide.
