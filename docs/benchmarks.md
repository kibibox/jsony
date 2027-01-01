# RC2B benchmark notes

See the [paired compact measurements against 1.0.1](rc2c.md) for the Date, BigInt, graph and typed-array follow-up. The historical results below use different fixtures and methods.

See the [historical 43-fixture table](rc2b-results.md). For current results run npm run build and npm run benchmark:comparative. Find samples under .dev-artifacts/packages/full. Keep cloning and serialization separate. A failed default path threw, a lossy result failed the fixture oracle. Direct BSON needs a document root. JS classes, custom extensions and structuredClone have different domains. See the [historical RC2 method](comparison.md).

For the dictionary and compression campaign run `OUT=results.json node --expose-gc scripts/formats.ts`. A quick pass accepts --quick. Use ROTATE=3, 7 and 11 for the three rotated quick processes. Seed 42135 generates 100 independently encoded records, each with 24 distinct 22-character field names and 14-character pseudo-random text values. The application vocabulary is specified up front. This favorable 100% coverage scenario measures reuse of known names. An independent training experiment uses separate 30-field training and 20-field evaluation structures. Its policies cover 16 through 4,096 entries and all useful names, with 4,436 useful keys in the measured training set.

Apple M4, macOS arm64, Node 26.14.0. The table reports medians of three process medians, milliseconds per 100 independent records. Five warmups, nine operations per phase for rotated quick runs and 25 for the full run, explicit GC between codecs. Each round includes both directions. Column medians need not add. Timings varied with machine load.

| Codec | Encode | Decode | Round | Bytes |
|---|---:|---:|---:|---:|
| JSON |0.2344|0.2206|0.4470|100900|
| Compact |0.7274|0.3338|0.9790|100900|
| cborg |1.0590|1.7268|2.3696|91400|
| msgpackr |0.5172|0.5373|0.9497|91500|
| MongoDB bson |0.4997|0.8906|1.3080|103700|
| CBOR |2.0193|2.4764|4.2217|91400|
| MessagePack |1.6203|2.7455|3.4227|91500|
| BSON |2.1103|2.8405|3.5528|103700|
| CBOR external |2.4455|1.5794|3.4058|43453|
| MessagePack external |1.5826|1.5413|2.8222|43256|
| BSON external |2.2398|3.4241|5.1025|61089|

The 25,121-byte manifest breaks even at 57 portable CBOR records or 53 external, 56 portable MessagePack or 53 external, and 65 portable BSON or 59 external. These figures exclude application registry framing, file page rounding and authentication. They assume one manifest. Two known names out of 24 started saving portable CBOR and MessagePack bytes in the coverage sweep. BSON needed four. Name length, vocabulary rank and escapes affect the crossover. Short or unique names can grow. Alphabetical assignment used 69,698 CBOR bytes at the 1,000-key training limit, versus 70,115 for estimated savings and 70,535 for frequency. All useful keys used 47,673 bytes but cost more to distribute. No fixed size or ranking policy is universally best.

| 100 records | Raw | Gzip per record | Brotli 4 per record | Zstd per record | Zstd batch |
|---|---:|---:|---:|---:|---:|
| JSON |100900|37239|35511|37458|27898|
| CBOR |91400|35219|31652|36275|29946|
| CBOR portable |46753|39513|36621|39248|28785|
| CBOR external |43453|33642|30986|34222|28742|
| MessagePack |91500|36116|32425|37162|30420|
| MessagePack portable |46556|40092|37040|39652|29095|
| MessagePack external |43256|34338|31670|34737|28594|
| BSON |103700|37725|33350|37097|28231|
| BSON portable |64689|44147|40162|43252|27419|
| BSON external |61089|37590|33027|37162|27302|

Batch compression loses per-record random access. The batch encodes a single list and therefore only one header. For compression samples the phase order is encode, compress, decompress, decode, total, in ms. File I/O is excluded. Gzip and Zstd use Node defaults. Large records use synthetic repetitive padding. Scale tests replay 100 generated records up to 100,000 operations with a field check. They do not represent independent production data. Heap observations include runtime and harness activity. See [storage](storage.md) for lifecycle choices.

## RC2C

Use the [semantic comparison](rc2c.md) for correctness-gated extended JSON, graph, attachment and adapter measurements. Historical numbers above use earlier harnesses.
