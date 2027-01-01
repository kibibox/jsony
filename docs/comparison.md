# RC2 comparison

Use native JSON when plain trees suffice. For small rich graphs devalue was faster and smaller. JSONY exposes editable per-node metadata, configurable keys and optional binary storage. Direct cborg is faster for ordinary CBOR. It fails the cyclic mixed case with default settings.

See the [RC2 table](rc2-results.md), [original RC1 report](results.md), [benchmark](../scripts/compare.ts) and [binary trials](binary.md). Run npm run benchmark:comparative after building. Set RC1 to the absolute path of the archived dist/native.js to include that baseline. Raw per-process JSON including samples is generated under .dev-artifacts/rc2/full by default. Existing RC1 evidence stays separate.

Node 26.14.0, three independent processes per library, two warmups and eleven measured operations per phase per process. Report the median of process medians. First calls include earlier fixture warmup in the same process. Round trips include encoding and reading. Deep strict equality plus fixture-specific identity and backing checks gate timing. A failed entry threw, lossy means an observed mismatch. structuredClone measures copying only. Errors exclude stack fidelity. Gzip and Brotli use Node defaults outside timings. Process maxRSS includes fixtures and runtime. Heap deltas after forced GC are noisy. No physical disk performance is inferred.

RC1 replay took 6.4944 ms for 1,000 records, RC2 compact 0.6328 ms. Native took 0.1250 ms. Own descriptors, graph tracking and structural scanning still cost time. Compact writes avoid canonical trees. Enriched reads expand into validated annotated nodes, with a separate numeric byte-array path. CBOR adds traversal and copying for native byte strings. A zero-filled 8 KiB Uint8Array took 1.5784 ms via JSONY CBOR and 0.0017 ms via direct cborg. Direct byte encoding omits JSONY backing records. The ordinary 1,000-row CBOR payload was smaller raw and larger after Brotli than compact JSON.

## Memory and storage

On Apple M4, Node 26.14.0, a separate CPU-profiled process per codec sampled heap after each of 100 round trips with explicit GC every 20. For 1,000 rows the largest sampled increases over post-GC baseline were 37,849,312 bytes for RC1, 8,233,528 for compact and 17,203,000 for CBOR. Final post-GC deltas were 247,584, 162,720 and 446,424 bytes. These observations include JIT and test overhead and can miss transient peaks within one operation.

Run `npm run benchmark:storage` for 31 separate synchronous measurements per phase. Each result is checked before timing and each restored copy checked afterward. Median milliseconds in one run, including filesystem page cache, without fsync.

| 1,000 rows | Encode | File write | File read | Restore |
|---|---:|---:|---:|---:|
| Compact text | 1.56142 | 0.34004 | 0.10863 | 0.63042 |
| CBOR array | 3.50042 | 0.54913 | 0.16062 | 3.04929 |
| CBOR sequence | 4.21871 | 0.44321 | 0.15696 | 2.60075 |

The storage harness also covers custom notation and annotated prices. Its timings include different warmup and load conditions from the comparative runs. For local exploration run `npm run playground` and open the printed file URL. The page uses predefined values and JSON.parse for custom input.
