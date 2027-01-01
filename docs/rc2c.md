<!-- FILE: docs/rc2c.md -->
# Comparing equivalent work

Run `npm ci` and `npm run build`. Primary commands from the repository root are `node scripts/equivalence.ts`, `node scripts/attachments.ts` and `node --expose-gc scripts/formats.ts --quick`. Redirect stdout to JSON, JSON Lines and JSON respectively. Run `npm run test:storage` for independent reference checks. For paired runs use `node scripts/paired.ts <baseline-directory>` where the directory contains an installation of all four RC2B packages.

Apple M4 arm64, Node 26.14.0, JSONY packages 1.0.0-rc.2c, SuperJSON 2.2.7, devalue 6.0.4, flatted 3.6.1, BSON and EJSON 8.0.0, cborg 7.0.1, msgpackr 2.1.5. Reusable instances, no initialization in timed calls. All times below are medians in milliseconds. Absolute results varied substantially between runs on this host. Compare within a row and campaign only.

## Ordinary values, extended values, graphs and embedded bytes

The first command measures seven rotated samples after a checked round trip and two warmups. All required conversions are timed. Columns below show independent round trips. The raw output includes separate encode and decode statistics, gzip bytes, sample heap deltas and RSS observations. Heap deltas include GC and are not allocation counts. Only passing candidates receive timings.

| Input and required result | Compact | Native solution | SuperJSON | devalue | Compact bytes |
|---|---:|---:|---:|---:|---:|
| 1,000 records with id, title and active | 2.986 | 0.850 plain | 2.337 | 5.289 | 44,281 |
| Same with a Date on every row | 41.024 | 3.324 known field | 8.728 | 6.838 | 122,171 |
| Also a BigInt | 46.329 | 8.673 tagged | 14.383 | 12.297 | 183,171 |
| 100 records with Date, BigInt, undefined, negative zero, Map, Set and bytes | 11.212 | 1.716 tagged | 2.839 | 1.267 | 59,721 |
| 100 connected records with Date, shared subtree and self-cycle | 2.493 | 0.631 ID table | 1.023 | 0.586 | 24,372 |
| 8,192 deterministic random bytes as Uint8Array | 2.037 | 0.029 tagged Base64 | 0.936 | 0.027 | 29,400 |

Native JSON also used 44,281 bytes for ordinary records. For Date records the reusable tagged conversion took 7.209 ms. Compact lost to that solution at every sampled density from 0.1% to 100%. A fixed tuple schema with Date and BigInt took 1.550 ms. It assumes the exact field list. The graph reference uses explicit indices and handles ordinary graphs, Date, Map and Set. It cannot restore arbitrary plugins. Plain JSON fails rich and graph requirements. Flatted passed simple cycles but lost Date in the connected workload. Buffer is unsupported by the compact sync benchmark. The external entry has its own Buffer policy.

On ordinary records CBOR, MessagePack and BSON took 8.418, 8.280 and 12.053 ms respectively. Direct cborg, msgpackr and BSON took 3.158, 1.016 and 2.025 ms. Direct BSON uses a single data field to carry an array root. Direct codec results apply only where the restored values pass. The adapters also validate unsupported encodings, translate metadata and preserve graph semantics.

Paired runs alternate RC2B and RC2C in one process with three warmup batches and 15 measured batches of three. Ordinary compact went from 1.835 to 1.314 ms. With ten Date-bearing rows per thousand it went from 10.861 to 3.461 ms. With 100 Date-bearing rows out of 100 it went from 2.440 to 2.620 ms. Neither sub-millisecond general serialization nor a 20% gap to all direct codecs was established.

## Contract and scope

Each fixture is both input and expected restored model. The [oracle](../scripts/references.ts) checks primitives with Object.is, prototypes, own enumerable keys, ordered collection contents, both directions of identity mapping, view offsets, bytes and backing relationships. Wire transformations are unrestricted. Fixtures contain dense arrays and ordinary enumerable properties. Object key enumeration order is tested separately in conformance tests. The tagged native reference reserves $t, reads the original holder for Dates and restores undefined after parsing. It assumes trusted input. Implementation examples are benchmark code, without production hostile-input validation.

Fully equivalent means passing on this fixture. Equivalent under documented profile includes targeted, known-schema, external dictionary and reference implementations. Lossy means restoration failed the oracle. Unsupported and failed describe exceptions, classified heuristically by type and message. Unselected cases are not tested. No speed is inferred from errors. Platform V8 serialization is a Node-only reference. Use ONLY and LIBS with comma-separated fixture and implementation names to isolate costs. Each run records the runtime, lock hash, seed and raw measurements.

## Shared dictionaries

The formats command uses seed 42135 and 100 records with 24 known long properties each. The 1,000-entry manifest costs 25,121 bytes. The equivalence command additionally varies 17, 32, 65, 128, 256 and 1,000 entries on the short-field records with three hits per row. The latter isolates unused vocabulary cost. Dictionary usefulness depends on repeated name bytes, compression and how often the manifest is amortized. External mode requires an authenticated enclosing fingerprint. Never guess the dictionary.

## External storage

The attachments command uses a fresh process per size, one warmup and three samples. It forces externalization even at 8 KiB except in the mixed case. The regular threshold embeds exactly 8 KiB. Inputs repeat a deterministic 256-byte pattern. Each memory provider starts empty and reads freshly written content. Filesystem trials include hashing, writes and reads with possible OS caching. No simulated cloud timings. The native solution uses the same provider with a known files array and local indices. Content addressing uses SHA-256, including verification on read.

Reference and lazy rows time metadata only. Partial also times one explicit load. Only eager rows restore all bytes. Main bytes plus unique provider bytes give stored size. Transfer counts the main document once plus bytes passed to put and returned by get, excluding protocol headers. Summed provider durations can overlap. RSS high-water marks are cumulative per process. Embedded JSONY and adapter runs stop at 1 MiB to bound temporary numeric arrays and view-key enumeration. Native Base64 stops at 10 MiB. The 100 MiB case covers external memory providers only.

For one 1 MiB Uint8Array the Base64 solution used 1,398,108 bytes and decoded in 2.316 ms. The external text document used 125 bytes plus 1,048,576 bytes stored separately and decoded eagerly in 0.615 ms. A reference read took 0.299 ms and fetched zero bytes. The known-schema native external reader took 0.295 ms for full retrieval. At 100 MiB eager retrieval took 12.944 ms and lazy handle construction took 0.327 ms. These memory-provider observations exclude network latency.

With 100 independent 64 KiB arrays holding identical content, content addressing reduced stored bytes from 6,553,600 to 65,536 before document overhead. It still required 100 provider puts. A single 100 MiB SHA-256 calculation took 87.722 ms. Count hashing and verification when estimating savings.

## Compact performance follow-up (1.0.1 baseline)

This separate experiment compares commit `907343b` with the working tree on Apple M4 arm64, Node 26.14.0. Each number is the median of three process medians in milliseconds. Each process rotated the passing codecs for 21 samples after correctness checks and two warmups. Encode, decode and round trip were timed independently. The two JSONY builds produced identical compact text and decoded each other's output on all measured fixtures.

| Input | Before round | After round | Speedup | Encode before → after | Decode before → after | Raw / gzip bytes |
|---|---:|---:|---:|---:|---:|---:|
| Ordinary records | 0.5715 | 0.6097 | 0.94× | 0.3713 → 0.3761 | 0.1488 → 0.1492 | 44281 / 5109 |
| Date | 6.6100 | 1.1849 | 5.58× | 0.8505 → 0.5762 | 5.7714 → 0.5878 | 122171 / 8445 |
| BigInt | 4.8131 | 1.2415 | 3.88× | 0.6655 → 0.7347 | 4.0827 → 0.5639 | 105281 / 8498 |
| Date + BigInt | 8.0714 | 1.5567 | 5.18× | 0.9661 → 0.7168 | 7.0965 → 0.8678 | 183171 / 12123 |
| Mixed rich values | 3.1854 | 1.6817 | 1.89× | 0.6889 → 0.5377 | 2.6055 → 1.2440 | 59721 / 1682 |
| Connected graph | 0.9036 | 0.4949 | 1.83× | 0.1697 → 0.1420 | 0.7362 → 0.3703 | 24372 / 784 |
| Uint8Array 32 B | 0.0128 | 0.0082 | 1.56× | 0.0053 → 0.0038 | 0.0089 → 0.0057 | 278 / 194 |
| Uint8Array 1 KiB | 0.0882 | 0.0565 | 1.56× | 0.0585 → 0.0334 | 0.0282 → 0.0239 | 3857 / 1658 |
| Uint8Array 8 KiB | 0.7630 | 0.4693 | 1.63× | 0.5460 → 0.3018 | 0.2134 → 0.1710 | 29400 / 11505 |
| Uint8Array 64 KiB | 6.0751 | 4.1461 | 1.47× | 4.7131 → 3.0041 | 1.3728 → 1.1699 | 234155 / 85629 |
| Uint8Array 1 MiB | 145.8879 | 98.2933 | 1.48× | 111.6831 → 82.7164 | 37.4795 → 33.3121 | 3743887 / 1350983 |

The first four rows use 1,000 records each. Mixed and connected use 100 each. One Date took 0.0097 → 0.0018 ms. With 1, 10 and 100 Date fields across 1,000 rows, round trips took 1.0497 → 0.4828, 1.0967 → 0.4957 and 1.5787 → 0.5627 ms. Sharing one Date across all rows took 4.4987 → 2.3868 ms. Eight BigInts spanning zero through 8,192 bits took 0.0522 → 0.0452 ms. Decimal conversion still dominates very large values.

Ordinary records were slower in the short comparison. Three isolated 101-sample controls measured 0.4444 → 0.4479 ms, a 0.8% increase. In the short comparison native JSON encoded in 0.0378 ms, decoded in 0.1085 ms and round-tripped in 0.1437 ms. It loses types or rejects the other workloads. For Date, Date + BigInt and connected graphs the corresponding known-field, tuple and ID-table references took 0.7687, 0.2815 and 0.2187 ms. V8 took 0.3144, 0.3626 and 0.0522 ms. V8 failed the backing-buffer oracle for the binary and mixed fixtures.

Typed arrays still require own-key inspection to reject custom properties, plus numeric JSON text. At 8 KiB the median observed heap change across encode, decode and round trip fell from 2.98 to 1.00 MiB. For Date records it rose from 4.22 to 4.76 MiB. These deltas include garbage collection and can be negative. The separate 10 MiB external memory-provider control stored 126 document bytes plus the payload. Median eager encode took 0.769 → 0.829 ms and decode took 0.471 → 0.423 ms over three samples.

To repeat the comparison, save the baseline core dist directory outside the checkout before rebuilding. Point JSONY_BASELINE at that copy's index.js and run the following three times against the optimized build. The JSON output includes per-codec timings, sizes, memory observations and rejected candidates.

```sh
JSONY_BASELINE=/absolute/path/to/baseline/dist/index.js SAMPLES=21 \
ONLY=rows,one,per1,per10,per100,dates,bigOnly,big,widths,sharedDate,mixed,connected,u32,u1024,bytes,u65536,u1048576 \
LIBS=JSONY,Before,JSON,superjson,devalue,V8,schema,knownDate,graph,array,tagged \
node scripts/equivalence.ts
```
