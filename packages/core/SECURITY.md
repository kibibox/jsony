<!-- FILE: packages/core/SECURITY.md -->
# Security

JSONY supports Node.js 24 and 26. No stable support window has been announced.

* Bound compressed and expanded bytes before parsing. Set workload-specific limits for strings, counts, binary data and graph size. Test under an isolated worker with time and memory budgets. Synchronous parsing cannot cancel itself.
* JSONY checks document structure, local references and supported plugin payloads. A 256-node traversal guard and separate extension nesting guards do not cap width, total allocations or all costs. Native JSON parsing happens first. Duplicate JSON keys are already collapsed at that point.
* Treat restored content as untrusted. Check expected fields, sizes, prototypes and allowed value classes. Never blindly merge user keys into configuration. Do not execute restored regular expressions on arbitrary input without reviewing their costs.
* Parsing uses registered codecs. It does not evaluate source or resolve remote references. Use an explicit minimal plugin list, including an empty list for kernel-only decoding. Structural validation alone cannot authorize a plugin or guarantee application invariants.
* Encoding custom objects can invoke trusted hooks, proxies or plugin callbacks. Async materialization may consume streams. Avoid secrets in metadata, errors, URLs and adjacent bytes of backing buffers.

The test suite exercises finite fixtures. It is not a security certification.

Binary readers apply input-byte checks before the underlying decoder. Other object, key, node, reference and depth checks can occur after allocation. Do not rely on them as complete resource isolation. Never silently substitute a dictionary. Verify manifests against a trusted source and authenticate externally identified record generations as a unit. A digest alone provides no provenance. Partial views require explicit full-backing permission in compact and binary writers. Copy the visible range before serialization when neighboring bytes are sensitive. Legacy annotated conversions preserve backing storage.

## External binary references

Only the optional storage entry can invoke an explicitly supplied provider. Authorize the namespace and object on every access. Authenticate documents before eager reads. Restrict response size in the provider before buffering. Configure maxObjects and maxBytes as well as input byte limits. Do not log document bodies, credentials or provider identifiers. SHA-256 consistency does not prove authorship. Use separate storage permissions for tenants. Review [retrieval, isolation and cleanup](https://github.com/kibibox/jsony/blob/main/docs/external-binary-storage.md).

## Reporting a concern

Use [GitHub private vulnerability reporting](https://github.com/kibibox/jsony/security/advisories/new) when available. If you cannot access the form, ask maintainers for a private channel without disclosing details. Never include customer data or credentials. Include the affected version, runtime, options, impact and a minimal synthetic case. Keep details out of public issues and pull requests. Plugins run with application privileges. Review them as code before registration.
