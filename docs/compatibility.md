# Compatibility

Existing applications importing the deprecated alias `JSONYDocument` can continue using it. New code can access the same document API through `JSONY.document`.

RC1 callers using JSONY.parse for document inspection can migrate to JSONY.document.parse. Keep the /native entry for annotated native conversions. The RC2 root JSONY.parse restores values. Use y4js(JSONY.document.parse(text)) for a known RC1 graph. Do not probe untrusted documents by trying different codecs.

Compact 1, annotated 1 and CBOR profile 1 are independent of npm versions. Pin the family, version, notation and plugin set in storage. No implicit header. Breaking grammar or payload changes require a new format version or semantic identity respectively. Preserve readers and test fixtures before migration. A plugin name ending in :1 identifies revision 1 of that payload. Fail closed on unknown application versions. See [storage](storage.md). Fixtures in the compact and binary tests cover an RC1 Date, scalar and CBOR 42.

## Partial views and dictionaries

Existing compact readers and annotated V1 remain available. Unconfigured CBOR keeps the RC2 writer profile for the shared value domain. RC2B rejects partial views in compact and binary encoding unless views "full" is explicitly selected. Prefer an isolated copy for data leaving a trust boundary. The new dictionary and notation headers require matching RC2B readers. Use [binary profiles](formats.md) when migrating. Store the profile independently from the package version.

## External storage

Existing compact, annotated, dictionary and binary formats remain usable. Upgrade the core and any binary adapters together before using storage. Old readers do not resolve the new external plugin. For legacy consumers restore eagerly and re-encode embedded values within supported limits. Keep original bytes and dictionary manifests during migration. Use explicit storage settings on the receiving side.

## Reader compatibility

Keep the same settings and update the packages together. No data migration is required. MessagePack reads now keep decoder state off the input view. The [RC2B bytes](../scripts/rc2b.json) cover all three profiles with and without a dictionary. The [RC2C fixtures](../scripts/rc2c.json) exercise embedded data, external V1 graphs and dictionary records. Run `npm run test:compatibility` after building.

A package upgrade does not select a grammar, plugin revision, dictionary generation or provider. Reject unknown versions in your application envelope before decoding. Older readers may reject a new semantic ID or mistake unfamiliar notation for ordinary fields.

JSONY supports Node.js 24 and 26. Browser tests exercise bundled ESM in Chrome with Web Crypto and IndexedDB. Other browsers are unverified. Buffer requires Node. Platform plugins require their corresponding native constructors.
