# Shared property dictionaries

Use a dictionary when many separately addressed objects reuse long field names. A dictionary replaces property names only. Strings in values, including identifiers, descriptions and secrets, are never automatically interned. Review property names before sharing manifests.

```js
import { dictionary, importDictionary, dictionaries } from "@kibibox/jsony/dictionary";
import { CBOR } from "@kibibox/jsony-cbor";

const d = await dictionary(["name", "description"], 1);
const manifest = JSON.stringify(d.manifest());
const writer = CBOR.create({ dictionary: d });
const bytes = writer.encode({ name: "Tea", unknown: 3 });
const trusted = await importDictionary(JSON.parse(manifest));
const reader = CBOR.create({ registry: dictionaries([trusted]) });
console.log(reader.decode(bytes).unknown === 3); // true
```

## Identity and lifecycle

The manifest contains exactly format, revision, properties and fingerprint. Format is 1. Revision is a positive JS safe integer. The position in the dense properties array is the unsigned ID, starting at zero. There is no independent ID field. Empty arrays and empty names are valid. Duplicate names, sparse arrays, unpaired surrogates, more than 65,536 entries, a name over 65,535 UTF-8 bytes or more than 4 MiB of name bytes fail. No Unicode normalization or locale collation.

Compute SHA-256 over UTF-8 of ECMAScript JSON.stringify applied to the array `["JSONY/property-dictionary",1,revision,properties]` with no indentation, BOM or trailing newline. The manifest uses lowercase hex. Records carry 32 raw bytes. For revision 1 and no properties the digest is `7722d3cc76bc8145b485f09f18057ebde9aaef3e6120765ff915c026a862756c`. For `["id","name","λ",""]` it is `00ea569a1e976b078e46d128c20cb45f40274288f8260aea1cefcfe44ee631a0`.

Creation and import use Web Crypto asynchronously in a secure context. All prepared operations are synchronous. Store the manifest in a trusted channel. A matching digest establishes identity, not authenticity or record integrity. The registry only looks up local prepared objects. Retain every referenced manifest and the appropriate package and plugin readers. Losing a dictionary can make authoritative bytes unrecoverable.

Use d.id(name), d.name(index), d.size, d.nameBytes and d.fingerprint. Missing names return undefined and are encoded literally. Invalid IDs throw. Use await d.successor(moreNames) for stable append-only assignments. A successor defaults to the next revision. New identity never authorizes reading an older payload. Readers can hold both revisions through a registry.

## Two modes

The portable default stores the fingerprint once per record. JSONY_DICTIONARY_NOT_FOUND carries the required fingerprint if present. Fetch and authenticate a manifest in application code, call importDictionary, then retry with a new registry. Never guess a mapping. Other codes are JSONY_DICTIONARY_FINGERPRINT_MISMATCH, JSONY_DICTIONARY_VERSION_UNSUPPORTED, JSONY_DICTIONARY_INVALID_IDENTIFIER and JSONY_DICTIONARY_INVALID_MANIFEST.

For external mode pass `{dictionary:d, external:generation.fingerprint}` to create on both ends. Store the codec, notation, profile and fingerprint transactionally alongside the generation. The supplied fingerprint must match d. The record carries an external marker only. Pairing a record with an unrelated but internally consistent generation can silently select incorrect names. Protect the binding separately. A missing context fails. Rebuild disposable data from the source on failure. See [storage](storage.md).

## Training

Call await trainDictionary(trainingRecords, {limit:1000,policy:"savings"}) and use its dictionary. analyzeProperties accepts an iterable of records and counts property names on supported plain objects, including nested values. It walks arrays and collection members, skips repeated object identity within one record and ignores class internals. Use trusted training inputs. The result includes entries, occurrences, totalBytes and repeatedBytes. The trainer reports hits, identifierBytes and estimatedSavings using CBOR integer widths. These are training estimates. Measure actual held-out bytes separately.

Only repeated nonempty names are added automatically. Frequency ranks by count, savings ranks by UTF-8 bytes times repeats after the first, alphabetical uses ascending UTF-16 code unit order. Ties use the same lexical order. Pass previous for append-only assignment. Train and evaluate on disjoint sources. Retain the name list, revision and measurement environment. A manifest stored once costs M bytes. For mean saving S per record, break-even is ceil(M/S) when S is positive. With one manifest per independent record subtract M every time. Each process pays its own preparation and heap costs.
