# CBOR profile 1

The optional [@kibibox/jsony-cbor](https://www.npmjs.com/package/@kibibox/jsony-cbor) exports CBOR.encode(value) returning Uint8Array, decode(bytes) returning unknown, sequence(bytes), encodeDocument and decodeDocument. It uses [cborg](https://github.com/rvagg/cborg) 7.0.1 and [RFC 8949](https://www.rfc-editor.org/rfc/rfc8949). No JSON text step. Use the [shared profiles](formats.md) for configured keys and dictionaries. String-keyed maps, definite arrays, UTF-8 text, finite numbers, booleans and null are native. Standard undefined, NaN and infinities are native. Signed zero uses the compact negative-zero wrapper. All JS BigInts use [tags 2 and 3](https://www.iana.org/assignments/cbor-tags/cbor-tags.xhtml) with unsigned big-endian magnitude n or -1-n to preserve even small BigInt types. Some readers normalize small bignums. Backing plugin bytes use a byte string. A standalone incoming byte string becomes Uint8Array. Other plugin and graph records use compact maps. Metadata stays JSON. Use document methods for authored annotations.

One input or sequence is limited to 16 MiB and bignum magnitude to 64 KiB. Unsupported tags, duplicate map keys, malformed UTF-8, indefinite collections and trailing items in single decode fail. Byte checks do not bound expanded heap. Run untrusted parsing in a resource-limited worker. Do not include secrets from adjacent backing bytes. No automatic class construction or global extension registry. See [interoperability](interoperability.md).

## Selection

A local 31-call median probe encoded an object containing 1,000 rows. Default settings and one process, milliseconds. These measurements concern direct libraries.

| Implementation | Bytes | Write | Read | 2^99 BigInt |
|---|---:|---:|---:|---|
| cborg 7.0.1 |29620|0.5162|0.4129|throws without tags|
| cbor-x 1.6.11 |31622|0.1670|0.1821|exact|
| @msgpack/msgpack 3.1.3 |29516|0.1803|0.1571|throws|
| msgpackr 2.1.5 |31518|0.0955|0.1548|throws|
| bson 8.0.0 |46797|0.2046|0.2455|decoded zero|

[MessagePack](https://github.com/msgpack/msgpack/blob/master/spec.md) offers compact integers through 64 bits, floats, bytes and timestamp extensions. Wider integers and graph extensions need agreements. [BSON](https://bsonspec.org/spec.html) suits document storage with dates, binary and signed integers. Top-level documents and length fields add overhead. CBOR provides standard bignums, undefined, byte strings and sequences. CBOR offers typed array and shared reference tags too. The profile uses explicit plugin maps to retain view offsets and backing identity across text and bytes. All candidates have JS and type support. Faster record dictionaries or structured cloning options would need additional interoperability tests. cborg provides strict controls, explicit tag handlers and a portable dependency-free implementation. It copies decoded bytes. This release prioritizes bounded independent records over incremental network streaming. No native accelerator required.

## Third parties

cborg is Apache-2.0, the adapter's only external runtime dependency, with no transitives. Redistributors including browser bundlers should supply its license, preserve applicable notices, mark modifications and include applicable NOTICE attribution per [section 4](https://www.apache.org/licenses/LICENSE-2.0). No separate NOTICE was present in the inspected distribution. The matching core is separately required. cbor-x (MIT, optional cbor-extract native helper) is test-only. MessagePack uses msgpackr (MIT, optional msgpackr-extract), BSON uses bson (Apache-2.0) and @msgpack/msgpack (ISC) is test-only. Retain applicable license and copyright notices if redistributing any of those tools. See [license status](../README.md#license).

The development-only cbor-x dependency may install cbor-extract 2.2.3 with a platform-specific binary, node-gyp-build-optional-packages 5.1.1 (both MIT) and detect-libc 2.1.2 (Apache-2.0). They are excluded from the adapter runtime. Review upstream [security information](https://github.com/rvagg/cborg/security) and rerun the lockfile audit when upgrading. Strict parsing and finite tests provide no security certification.
