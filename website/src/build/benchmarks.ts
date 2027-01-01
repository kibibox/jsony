// FILE: website/src/build/benchmarks.ts
import assert from "node:assert/strict";
import { type Assets, read, site } from "./config.ts";
import { code, esc } from "./components.ts";
import {
  type Campaign,
  type Row,
  pass,
  number,
  display,
  fixtures,
  families,
  metrics,
  primary,
  status,
  table,
  label,
  version,
} from "../client/campaign.ts";
export function benchmarkPage(
  asset: (name: string, ext: string, text: string, key?: string) => void,
  assets: Assets,
) {
  const data: Campaign = JSON.parse(read("website/src/content/benchmarks.json"));
  const rows = data.results;
  assert(data.schema === 1 && data.samples >= 20 && data.lock.length === 64 && data.source.length === 64);
  const keys = new Set<string>();
  const fields = ["encode", "decode", "round", "ops", "p95", "bytes", "gzip", "brotli", "rss"] as const;
  for (const r of rows) {
    const key = [r.category, r.name, r.lib].join("/");
    assert(!keys.has(key) && families[r.category] && fixtures[r.name] && /^[\w]+$/.test(r.lib), key);
    keys.add(key);
    assert(pass(r) || ["LOSSY", "UNSUPPORTED", "FAILED", "NOT TESTED"].includes(r.status));
    for (const k of fields)
      assert(pass(r) ? Number.isFinite(r[k]) && r[k]! > 0 : r[k] === undefined, key + " " + k);
    if (pass(r) && r.category === "E") assert(r.bytes === r.main! + r.external! && r.downloaded! >= 0);
    assert(/^[\w.-]+$/.test(version(data, r)!));
  }
  for (const id of Object.keys(families)) assert(rows.some((r) => r.category === id && pass(r)));
  for (const r of rows.filter((r) => "ABCD".includes(r.category)))
    for (const lib of primary) assert(keys.has([r.category, r.name, lib].join("/")));
  asset("results", "json", JSON.stringify(data));
  const columns: (keyof Row)[] = [
    "category",
    "name",
    "lib",
    "status",
    ...fields,
    "main",
    "external",
    "downloaded",
  ];
  asset(
    "results",
    "csv",
    [
      [...columns, "version"].join(","),
      ...rows.map((r) => [...columns.map((k) => r[k]), version(data, r)].join(",")),
    ].join("\n") + "\n",
    "csv",
  );
  const options = (items: Record<string, string>, selected: string) =>
    Object.entries(items)
      .map(
        ([k, v]) => '<option value="' + k + '" ' + (k === selected ? "selected" : "") + ">" + v + "</option>",
      )
      .join("");
  const initial = display(data, "B", "big", "round");
  const matrix = table(
    ["Fixture", "JSONY", "Seroval", "SuperJSON", "devalue", "Native JSON"],
    [
      "rows",
      "one",
      "bigOnly",
      "missing",
      "numbers",
      "collections",
      "regexp",
      "circle",
      "shared",
      "connected",
      "sharedDate",
      "sharedBinary",
      "bytes",
      "views",
      "view",
    ].map((name) => [
      fixtures[name]!,
      ...primary.map((lib) => {
        const r = rows.find((r) => r.category !== "F" && r.name === name && r.lib === lib)!;
        return pass(r) ? "<strong>" + status(r) + "</strong>" : status(r);
      }),
    ]),
  );
  const attachments = rows.filter((r) => r.category === "E" && r.name === "equal" && pass(r));
  const max = Math.max(...attachments.map((r) => r.bytes!));
  const storage = table(
    ["Operation", "Document B", "External B", "Stored B", "Fetched B"],
    attachments.map((r) => [label(r), ...[r.main!, r.external!, r.bytes!, r.downloaded!].map(number)]),
  );
  const bars = attachments
    .filter((r) => ["JSONY", "external", "sha"].includes(r.lib))
    .map(
      (r) =>
        '<div class="stored">' +
        label(r) +
        " · " +
        number(r.bytes!) +
        ' B<svg width="100%" height="12" aria-hidden="true"><rect height="12" width="' +
        (100 * r.main!) / max +
        '%" fill="var(--accent)"/><rect x="' +
        (100 * r.main!) / max +
        '%" width="' +
        (100 * r.external!) / max +
        '%" height="12" fill="#748ad4"/></svg></div>',
    )
    .join("");
  const sections = {
    performance: "Performance",
    size: "Encoded size",
    fidelity: "Fidelity",
    attachments: "External attachments",
    methodology: "Methodology",
    reproduce: "Reproduce results",
  };
  const heading = (id: keyof typeof sections) => '<h2 id="' + id + '">' + sections[id] + "</h2>";
  return {
    outline: Object.entries(sections)
      .map(([id, text]) => '<a href="#' + id + '">' + text + "</a>")
      .join(""),
    body: `
 <div class="campaign">
 <div class="run-info">JSONY ${data.versions.JSONY} · ${esc(data.cpu)} · Node ${data.node} · ${data.date.slice(0, 10)} UTC</div>
 ${heading("performance")}
 <section class="lab explorer">
 <div class="pickers">
 <label>Workload<select id="family" disabled>${options(families, "B")}</select></label>
 <label>Dataset<select id="fixture" disabled>${options({ big: fixtures.big! }, "big")}</select></label>
 <label>Metric<select id="metric" disabled>${options(metrics, "round")}</select></label>
 </div>
 <p class="scale">Lower is better · zero baseline · 1× is the lowest verified value</p>
 <div id="comparison" aria-live="polite">${initial.chart}</div>
 <noscript>Enable JavaScript to change the comparison or download all results below.</noscript>
 </section>
 <p>Full means the restored fixture passed every check. Profile means the result depends on a schema, reserved tags or limited retrieval. See <a href="#methodology">methodology</a> for scope.</p>
 ${heading("size")}
 <p>Bytes for the selected dataset. Ratios divide raw bytes by compressed bytes. Higher ratios mean more compression.</p>
 <div id="sizes">${initial.sizes}</div>
 ${heading("fidelity")}
 <p>Each cell comes from a round trip in this run. A single fixture cannot establish support for an entire type.</p>${matrix}
 ${heading("attachments")}
 <p>Three distinct 64 KiB arrays contain identical bytes. Green shows the document, blue the separate payload. SHA-256 storage keeps one copy of matching content.</p>
 ${bars}${storage}
 <p>Fetched counts provider reads only. Embedded bytes arrive inside the document. Reference and lazy modes return metadata without loading bytes. Load last fetches one file. Eager reads restore all files. Compression applies only to the document, with external bytes added in full.</p>
 ${heading("methodology")}
 <p><strong>Equivalent work.</strong> The oracle checks exact numbers including negative zero, BigInt, own keys, prototypes, milliseconds, RegExp state, ordered collections, cycles and shared identity in both directions. Binary checks include offsets, lengths, backing identity and bytes. Lossy means a mismatch, unsupported means a recognized rejection and failed means another error. Untested cases carry no measurements.</p>
 <p><strong>Profiles.</strong> Use native JSON for plain data. A known schema can avoid discovery by converting specific fields or indexing files. Tagged JSON reserves $t and the graph control uses an object table. These controls assume trusted fixtures. Seroval uses toJSON and fromJSON with JSON text, without source evaluation. SuperJSON and devalue use stringify and parse. JSONY uses compact text with full synthetic backing allowed.</p>
 <p><strong>Node Buffer.</strong> The fixture requires the exact Buffer prototype and backing relationships. JSONY’s standard Uint8Array plugin accepts only the exact Uint8Array prototype. Buffer is a subclass, so the default codec rejects it even with full backing enabled.</p>
 <p><strong>Transports.</strong> V8 uses Node serialization. The adapter suite pairs JSONY with cborg, msgpackr without records and BSON with a data wrapper. Passing a plain record says nothing about preserving graphs.</p>
 <p><strong>Sampling.</strong> Deterministic rows and seeded bytes (seed ${data.seed}). Two warmups precede ${data.samples} rotated samples. Medians use milliseconds per fixture. Encode and decode run separately from the complete round trip except for attachments, which time both phases of one async operation. Tiny fixtures are sensitive to timer noise. Gzip defaults and Brotli quality 4 run outside timers.</p>
 ${data.load && data.started ? `<p>Run window from ${esc(data.started)} to ${esc(data.date)}. One-minute system load averaged ${data.load.before[0]?.toFixed(2)} at the start and ${data.load.after[0]?.toFixed(2)} at completion on ${data.load.logicalCPUs} logical CPUs. Background activity can affect timings.</p>` : ""}
 <p>Downloads include round-trip operations per second, nearest-rank p95 in ms and maximum observed process RSS in bytes. RSS includes other allocations and runtime state. Attachment trials use fresh in-memory providers, concurrency four and forced GC outside timing. They measure no network or disk latency.</p>
 ${heading("reproduce")}
 <p><a id="campaign-data" download href="${assets.results}">Download JSON</a> · <a download href="${assets.csv}">Download CSV</a> · <a href="${site.repo}/blob/main/docs/rc2c.md">Historical RC2C report</a></p>
 ${code("npm ci\nnpm run build\nnpm run benchmark:website\nnpm run pages:build\nnpm run pages:preview", "sh")}
 <p>Run from the matching source checkout. The website command refreshes the snapshot using the equivalence and attachment suites. The separate benchmark:comparative command runs the broader comparison.</p>
 <p>${esc(data.os)} · ${data.arch} · schema ${data.schema}<br>Base commit <code>${data.commit}</code>${data.dirty ? " with local changes" : ""}<br>Source SHA-256 <code>${data.source}</code><br>Lockfile SHA-256 <code>${data.lock}</code></p>
 </div>`,
  };
}
