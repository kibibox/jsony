// FILE: website/src/client/campaign.ts
export interface Row {
  category: string;
  name: string;
  lib: string;
  status: string;
  encode?: number;
  decode?: number;
  round?: number;
  ops?: number;
  p95?: number;
  bytes?: number;
  gzip?: number;
  brotli?: number;
  rss?: number;
  main?: number;
  external?: number;
  downloaded?: number;
}
export interface Campaign {
  schema: 1;
  started?: string;
  load?: { before: number[]; after: number[]; logicalCPUs: number };
  date: string;
  node: string;
  os: string;
  cpu: string;
  arch: string;
  samples: number;
  seed: number;
  lock: string;
  commit: string;
  source: string;
  dirty: boolean;
  versions: Record<string, string>;
  results: Row[];
}
export const pass = (r: Row) =>
  r.status === "FULLY EQUIVALENT" || r.status === "EQUIVALENT UNDER DOCUMENTED PROFILE";
export const families: Record<string, string> = {
  A: "Ordinary JSON",
  B: "Rich values",
  C: "Object graphs",
  D: "Binary data",
  E: "External attachments",
  F: "Binary transports",
};
export const fixtures: Record<string, string> = {
  primitive: "Number",
  small: "Small object",
  nested: "Nested object",
  large: "1,000 unique keys",
  rows: "1,000 records · repeated keys",
  ten: "10,000 records",
  missing: "Undefined property",
  regexp: "RegExp · lastIndex 2",
  big10: "BigInt · 1%",
  big100: "BigInt · 10%",
  bigOnly: "BigInt · 100%",
  sharedDate: "Shared Date · 1,000 rows",
  widths: "BigInt · signed and wide",
  one: "One Date + ISO text",
  dates: "Date · 100%",
  big: "Date + BigInt · 1,000 rows",
  optional: "Optional undefined + rich fields",
  numbers: "NaN, −0 and infinities",
  collections: "Map and Set",
  mixed: "Mixed values · 100 rows",
  shared: "Shared object",
  branches: "Shared across branches",
  self: "Self-reference",
  mutual: "Mutual references",
  circle: "Circular array",
  map: "Cyclic Map and Set",
  deep: "60 nested objects",
  connected: "Connected graph · 100 rows",
  sharedBinary: "Shared Uint8Array",
  view: "DataView · offset 2",
  words: "Uint16Array",
  floats: "Float64Array",
  bytes: "Uint8Array · 8 KiB",
  zeros: "Zero bytes · 8 KiB",
  compressed: "Gzipped records",
  structured: "Uint32 byte pattern",
  buffer: "Node Buffer",
  backing: "ArrayBuffer",
  views: "Shared backing · seven views",
  repeated: "Shared bytes + cycle",
  u32: "Uint8Array · 32 B",
  u1024: "Uint8Array · 1 KiB",
  u65536: "Uint8Array · 64 KiB",
  u1048576: "Uint8Array · 1 MiB",
  single: "One file · 64 KiB",
  equal: "Three equal files · 64 KiB each",
  ...Object.fromEntries(
    [1, 10, 50, 100, 250, 500, 1000].map((n) => ["per" + n, "Date · " + n / 10 + "% · " + n + " fields"]),
  ),
};
export const labels: Record<string, string> = {
  JSON: "Native JSON",
  superjson: "SuperJSON",
  seroval: "Seroval",
  flatted: "Flatted",
  schema: "JSON · schema",
  knownDate: "JSON · schema",
  tagged: "JSON · tagged",
  graph: "JSON · graph",
  mongodb: "Direct BSON",
  cborg: "Direct CBOR",
  msgpackr: "Direct MessagePack",
  CBOR: "JSONY CBOR",
  MessagePack: "JSONY MessagePack",
  BSON: "JSONY BSON",
  native: "Native · schema",
  external: "JSONY · eager",
  reference: "JSONY · references",
  lazy: "JSONY · lazy",
  partial: "JSONY · load last",
  sha: "JSONY · SHA-256",
};
export const metrics = {
  round: "Round trip",
  encode: "Encode",
  decode: "Decode",
  bytes: "Raw size",
  gzip: "Gzip size",
  brotli: "Brotli size",
};
export type Metric = keyof typeof metrics;
export const primary = ["JSONY", "seroval", "superjson", "devalue", "JSON"];
export function label(r: Row) {
  return r.category === "E" && r.lib === "JSONY" ? "JSONY · embedded" : (labels[r.lib] ?? r.lib);
}
export function version(c: Campaign, r: Row) {
  return c.versions[r.lib] ?? (label(r).startsWith("JSONY") ? c.versions.JSONY : c.node);
}
export const status = (r: Row) =>
  pass(r)
    ? r.status.startsWith("FULL")
      ? "Full"
      : "Profile"
    : r.status[0] + r.status.slice(1).toLowerCase();
export const number = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 6 });
export function table(headers: string[], rows: string[][]) {
  return (
    '<div class="scroll" tabindex="0"><table><thead><tr>' +
    headers.map((h) => '<th scope="col">' + h + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        ([h, ...cells]) =>
          '<tr><th scope="row">' + h + "</th>" + cells.map((v) => "<td>" + v + "</td>").join("") + "</tr>",
      )
      .join("") +
    "</tbody></table></div>"
  );
}
export function display(c: Campaign, category: string, name: string, metric: Metric) {
  const rows = c.results.filter((r) => r.category === category && r.name === name);
  const size = ["bytes", "gzip", "brotli"].includes(metric);
  const value = (r: Row) => r[metric]!;
  const ranked = rows
    .filter((r) => pass(r) && !["lazy", "reference", "partial"].includes(r.lib))
    .sort((a, b) => value(a) - value(b));
  const others = rows.filter((r) => pass(r) && !ranked.includes(r));
  const best = ranked[0];
  function group(list: Row[], compare: boolean) {
    const max = Math.max(...list.map(value));
    return list
      .map((r) => {
        const n = value(r);
        const color = label(r).startsWith("JSONY") ? "JSONY" : r.lib;
        return (
          '<div class="reading" data-lib="' +
          r.lib +
          '"><div><strong>' +
          label(r) +
          "</strong> <small>" +
          version(c, r) +
          " · " +
          status(r) +
          "</small></div><b>" +
          number(n) +
          (size ? " B" : " ms") +
          "</b><span>" +
          (compare && best ? (n / value(best)).toFixed(2) + "×" : "") +
          '</span><progress aria-hidden="true" class="' +
          color +
          '" max="' +
          max +
          '" value="' +
          n +
          '"></progress></div>'
        );
      })
      .join("");
  }
  const excluded = rows
    .filter((r) => !pass(r))
    .map((r) => "<li>" + label(r) + " " + version(c, r) + " · " + status(r) + "</li>");
  const note =
    category === "E"
      ? "Only complete restores are ranked. Sizes include external payloads."
      : category === "F"
        ? "Direct codecs use their own formats. A pass covers only this fixture."
        : category === "D"
          ? "Views must retain offsets and backing identity. Full synthetic backing is allowed. Native JSON and Flatted skip the 1 MiB index expansion."
          : category === "B"
            ? "Density uses 1,000 records. Profile rows rely on explicit tags or known fields."
            : category === "C"
              ? "Both shared identity and distinct objects must survive."
              : "Native JSON is the baseline for plain records.";
  const chart =
    '<p class="bench-note">' +
    note +
    "</p>" +
    (ranked.length ? group(ranked, true) : "<p>No candidate passed this fixture.</p>") +
    (others.length ? "<p>Limited reads · separate scale, unranked</p>" + group(others, false) : "") +
    (excluded.length ? '<ul class="excluded">' + excluded.join("") + "</ul>" : "");
  const sizes = !rows.some(pass)
    ? "<p>No verified sizes for this fixture.</p>"
    : table(
        ["Codec", "Raw B", "Gzip B", "Brotli B"],
        rows
          .filter(pass)
          .map((r) => [
            label(r),
            number(r.bytes!),
            ...[r.gzip!, r.brotli!].map((n) => number(n) + " · " + (r.bytes! / n).toFixed(2) + "×"),
          ]),
      );
  return { chart, sizes };
}
