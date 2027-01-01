<!-- FILE: packages/core/docs/validation.md -->
# Validation and graph regression tests

- **JSON laws:** round-trip and successful-projection stability pass for the entire
  generated corpus; normalization retains canonical identity and metadata. Profiles
  include actual 24–80-level chains, wide, alternating, primitive-heavy, Unicode-heavy
  and empty-heavy values. Errors carry seed/profile/index plus validator path/diff.
- **Numbers/strings:** `Object.is` verifies signed zero, NaN, infinities, subnormals,
  finite extremes and safe-integer boundaries through JS wire conversion. JSON numbers
  retain ordinary JSON wire limitations for negative zero. BigInt is
  supported by compact encoding and has no native JSON number representation. Long strings, control characters, lone surrogates and RTL/combining
  text survive. URN-looking strings never become references implicitly.
- **Grammar/prototypes:** 70 one-fact mutations, also tested nested, reject with
  repeatable TypeErrors. `$*` fields reject at root/object/array/schema locations.
  Metadata remains ordinary JSON. Invisible data, accessors, decorated/sparse arrays
  and unsupported prototypes reject; own `__proto__` and other hostile keys preserve
  data without altering prototypes. No eval or coercion is introduced.
- **Graphs/local refs:** 20 seeded cyclic graphs use a source/restored bijection to
  detect splitting and merging. Mixed arrays/objects, NaN/-0, forward refs, document
  scope and 10,000 repeated shared entries pass. IDs have no durable external meaning.
- **Aware/plugins:** mutual, fresh-instance, original-instance-in-container and
  acceptance re-entry reject boundedly. Malformed hook/plugin outputs cannot bypass
  validation. All predicates run before a conversion when detecting ambiguous claims;
  2/8/32-plugin order is repeatable. Repeated extension roots with self references
  preserve identity. Separate extensions do not promise cross-output object caching.
- **Metadata/collisions:** consumer context survives validation, normalization,
  enrichment and JSON wire transport. Incompatible unresolved enrichment fails.
- **Offload/lazy references:** text/Blob/ArrayBuffer/Uint8Array wire references load
  equivalently through the in-memory fixture. A loader configured to throw is untouched
  by validation, normalization, metadata enrichment and copying. Corruption, missing
  anchors and mismatched semantic types fail at the loader. Anchor strings convey no
  network/storage/security authority. Payload size does not enlarge the reference.
- **Projection:** references at first/middle/last positions in arrays and objects
  fail, rather than erasing properties or shifting indices. Extended values also
  fail strict JSON projection. `exact` alone supplies semantic context, not a factory.
- **Aliasing/determinism:** JSON conversion and both projections do not mutate input;
  projected/restored payload containers are fresh. Normalization identity and shallow
  nested-metadata aliases are intentional and documented. No deep-freeze
  guarantee applies. Repeated graph/plugin operations remain deterministic.
