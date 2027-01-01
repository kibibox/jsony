<!-- FILE: packages/core/docs/performance.md -->
# Reproducible v1 performance/size baseline

Run `npm run benchmark` in this package. `scripts/benchmark.ts` and its dedicated
colocated tests report JSON rows; timing values are never unit-test gates. Cases
cover primitive/small/medium/large JSON, arrays, sharing/cycles, Date/Map, typed
arrays, opaque references and explicit JSONY. No external fixtures, network, sleeps
or production storage.

Each operation reports its first measured call (`coldMs`, only **cold-ish**, since
setup/other operations have warmed the process), then wall time and ops/sec for 30
repeated calls. Low-level projection/restoration use a precomputed document; their
numbers exclude ingress. Unsupported operations report errors rather than fabricated
throughput. Native ratios use JSON.stringify for that case as the named baseline,
not a claim of identical semantics. Dispatch rejection uses 300 calls and compares
identical unsupported inputs under defaults versus an empty set.

Three independent reports on Node 26.8.2 / local macOS produced these warm medians:

| Case | Native stringify ms / 30 | JSONY stringify ms / 30 | JSONY ops/sec | Native bytes | JSONY bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| primitive 42 | 0.003 | 0.065 | 460,950 | 2 | 32 |
| small object | 0.002 | 0.281 | 106,793 | 15 | 98 |
| 20 records | 0.016 | 1.420 | 21,130 | 541 | 2,230 |
| 1,000 nested records | 2.523 | 133.570 | 225 | 64,781 | 265,810 |
| 200-number array | 0.017 | 3.309 | 9,065 | 691 | 6,720 |
| cycle | unsupported | 0.178 | 168,658 | — | 128 |
| Date | 0.016 | 0.290 | 103,553 | 26 | 108 |
| Uint16Array | 0.006 | 0.785 | 38,231 | 23 | 528 |
| already-explicit 100 records | 0.322 | 8.234 | 3,643 | 11,110 | 11,110 |

JSONY validates, preserves context and encodes identities; native JSON does not.
For the larger JSON tree, stringify is about 53× native and its document is 4.10×
the size. Native Date serialization is an ISO string, not lossless native restoration;
native typed-array output also omits backing-buffer identity. Those sizes/times are
illustrations, not equivalent-feature comparisons. Ratios for tiny operations are
particularly noisy; a medium-case native run had a scheduling/GC outlier.

Large-case operation medians (milliseconds per 30; first measured call from report 1):

| Operation | First call ms | Warm ms / 30 |
| --- | ---: | ---: |
| JSONY.stringify | 6.530 | 133.570 |
| JSONY.parse | 4.591 | 120.515 |
| JSONY.enrich | see emitted report | 49.067 |
| JSONY.plain | see emitted report | 152.616 |
| JSONY.simplify | see emitted report | 170.409 |
| json4y | 1.078 | 30.644 |
| y4json | 4.526 | 99.590 |
| js4y | 5.703 | 150.913 |
| y4js | 5.525 | 125.090 |

The reporter emits all cold/warm/raw ratios; repeat locally rather than treating
these machine-specific numbers as budgets. No kernel optimization was made from
synthetic ratios. A real exponential *facade preflight* defect was fixed separately
with a deterministic operation-count/shared-identity regression.

## Dispatch and size boundaries

For a genuinely unsupported class, both configurations reject. The 28-plugin set
took 2.947/2.956/2.952 ms per 300 rejections; `plugins: []` took
2.711/2.704/2.719 ms. Median overhead is roughly 1.09× in this profile. Plain JSON
uses the kernel's built-in fast path and does not exercise 28 acceptance predicates;
Date/Map cannot be compared to successful kernel-only conversion because that mode
correctly rejects them. The report includes these distinctions explicitly.

No compression, binary format, production schema service or storage was introduced.

## Async ecosystem measurements (2026-09-29)

Run `npm run benchmark:async`. Three independent Node 26.8.2 runs, 30 warm operations
per row; medians below include fixture construction and awaited completion. Cold-ish
first calls include lazy platform initialization. Fresh streams/bodies are used for
every iteration; Request/Response use in-memory bodies and never fetch. The externalizer
is a test-only Map holding a 16 KiB string. No timing assertion is added to unit tests.

| Case | Operation | Cold-ish ms | Warm ms / 30 | JSONY bytes |
| --- | --- | ---: | ---: | ---: |
| small-json | enrich | 0.186 | 0.211 | 211 |
| small-json | stringify | 0.054 | 0.326 | 211 |
| small-json | asyncEnrich | 0.028 | 0.145 | 211 |
| small-json | asyncStringify | 0.020 | 0.272 | 211 |
| Promise | asyncEnrich | 7.487 | 1.031 | 115 |
| Promise | asyncStringify | 0.042 | 0.998 | 115 |
| Blob | asyncEnrich | 4.601 | 98.867 | 34966 |
| Blob | asyncStringify | 3.576 | 109.721 | 34966 |
| ReadableStream | asyncEnrich | 2.063 | 0.799 | 1178 |
| ReadableStream | asyncStringify | 0.026 | 0.677 | 1178 |
| Request | asyncEnrich | 5.064 | 98.467 | 35228 |
| Request | asyncStringify | 3.529 | 105.206 | 35228 |
| Response | asyncEnrich | 3.531 | 95.195 | 35212 |
| Response | asyncStringify | 3.381 | 103.041 | 35212 |
| fake-externalization | asyncEnrich | 0.173 | 0.345 | 49 |
| fake-externalization | asyncStringify | 0.012 | 0.318 | 49 |

On this tiny JSON fixture asyncEnrich/sync enrich measured 0.69× and asyncStringify/
sync stringify 0.83×. Sub-millisecond loop totals and fixed measurement ordering are
JIT/noise-sensitive; these numbers do **not** establish an async speed advantage.
No optimization was made from them. Blob/body byte arrays deliberately use existing
canonical grammar (about 35 KiB JSONY for 1 KiB bytes); the opaque offload reference
is 49 bytes. Large payload storage remains an application adapter decision.
