// FILE: website/src/build/components.ts
import { type Route, type Assets, site, states, routes, nav } from "./config.ts";
import { JSONY, js4y } from "@kibibox/jsony";
import { strict as assert } from "node:assert";
import hljs from "highlight.js";
export const esc = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
export function code(text: string, lang = "") {
  const language = lang === "sh" ? "bash" : lang === "jsony" ? "json" : lang;
  return (
    "<pre><code>" +
    (hljs.getLanguage(language) ? hljs.highlight(text, { language }).value : esc(text)) +
    "</code></pre>"
  );
}
const docs = routes.filter((r) => r.group);
export function layout(
  page: Route,
  body: string,
  outline: string | undefined,
  base: string,
  assets: Assets,
  canonical: string,
) {
  const { path, title, group, description, file } = page;
  const pronunciation = `<div class="pronunciation" data-name="JSONY"><span>Pronounced <strong>JAY</strong>-suh-nee</span><button type="button" hidden aria-label="Listen to JSONY pronunciation"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4 5 9H2v6h3l6 5zM15 9a4 4 0 0 1 0 6M18 5a9 9 0 0 1 0 14"/></svg><span>Listen</span></button><span role="status"></span><a href="${assets.pronunciation}">Open recording</a></div>`;
  if (!path) body = body.replace("</h1>", "</h1>" + pronunciation);
  if (path === "docs/faq/") body = body.replace("</p>", "</p>" + pronunciation);
  const link = (r: Route, label = r.title) =>
    '<a href="' +
    base +
    r.path +
    '"' +
    (path === r.path ? ' aria-current="page"' : "") +
    ">" +
    label +
    "</a>";
  const navigation =
    nav
      .map((p) => link(routes.find((r) => r.path === p)!, p === "docs/" ? "Documentation" : undefined))
      .join("") +
    '<a href="' +
    site.repo +
    '">GitHub ↗</a>';
  const sidebar = docs
    .map((r, i) => (r.group !== docs[i - 1]?.group ? "<strong>" + r.group + "</strong>" : "") + link(r))
    .join("");
  const i = docs.indexOf(page),
    prev = docs[i - 1],
    next = docs[i + 1];
  const image = site.origin + assets.social;
  const extra =
    path === "playground/" || path === "docs/graphs/"
      ? "lab"
      : path === "docs/storage/"
        ? "storage"
        : path === "benchmarks/"
          ? "bench"
          : "";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; media-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · ${site.name}</title><meta name="description" content="${esc(description)}">
<meta name="robots" content="${!path.endsWith("404.html") && site.state !== "private-preview" ? "index,follow" : "noindex,nofollow"}">
<link rel="canonical" href="${canonical}"><meta property="og:url" content="${canonical}">
<meta property="og:title" content="${site.name} · ${title}"><meta property="og:type" content="website">
<meta property="og:description" content="${esc(description)}"><meta property="og:image" content="${image}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${assets.mark}"><link rel="stylesheet" href="${assets.css}">
<script defer src="${assets.site}"></script>${extra ? '<script defer src="' + assets[extra] + '"></script>' : ""}
</head><body><a class="skip" href="#main">Skip to content</a>
<header><div class="bar frame"><a class="brand" href="${base}"><img width="34" height="34" alt="" src="${assets.mark}">${site.name}</a><small>v${site.version}</small>
<nav aria-label="Primary">${navigation}</nav>
<button id="search" aria-haspopup="dialog">Search <kbd>⌘ K</kbd></button>
<select aria-label="Theme" id="theme"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select>
<details class="menu"><summary>Menu</summary><nav aria-label="Mobile">${navigation}${sidebar}</nav></details></div></header>
<dialog data-index="${assets.search}" aria-label="Documentation search"><form method="dialog"><input aria-label="Search documentation" placeholder="Search types, guides, APIs…" autofocus><button>Close</button></form><output>Loading…</output><ol></ol></dialog>
<main tabindex="-1" id="main" class="frame ${group ? "docs" : ""}">
${group ? '<nav class="side" aria-label="Documentation">' + sidebar + "</nav>" : ""}
<article class="${path === "playground/" ? "play" : ""}">${path ? '<div class="eyebrow">' + (group || site.name + " / " + (extra ? "Live examples" : "404")) + "</div><h1>" + title + "</h1>" : ""}
${body}
${
  group
    ? `<p class="source"><a href="${site.repo}/blob/main/${file}">View source ↗</a></p>
<nav class="pager" aria-label="Reading order">${prev ? link(prev, "← " + prev.title) : "<span></span>"}${next ? link(next, next.title + " →") : ""}</nav>`
    : ""
}</article>
${group && outline ? "<aside><strong>On this page</strong>" + outline + "</aside>" : ""}
</main><footer class="frame"><span>${site.copyright}</span><a href="https://www.npmjs.com/package/@kibibox/jsony">npm ↗</a><a href="${site.repo}/issues">GitHub issues ↗</a><a href="${base}docs/license/">MIT License</a><a href="${base}notices.txt">Third-party notices</a><a href="${site.company}">KibiBox ↗</a></footer></body></html>`;
}
export function home(base: string) {
  const customer = { name: "Alice", joined: new Date("2026-01-01T00:00:00Z") };
  const order: {
    id: bigint;
    customer: typeof customer;
    recipient: typeof customer;
    note: undefined;
    self?: unknown;
  } = { id: 2n ** 80n, customer, recipient: customer, note: undefined };
  order.self = order;
  const copy = JSONY.parse(JSONY.stringify(order));
  assert(
    copy &&
      typeof copy === "object" &&
      "customer" in copy &&
      "recipient" in copy &&
      "self" in copy &&
      "id" in copy,
  );
  assert(copy.customer && typeof copy.customer === "object" && "joined" in copy.customer);
  const checks = {
    "copy.customer === copy.recipient": copy.customer === copy.recipient,
    "copy.self === copy": copy.self === copy,
    "copy.customer.joined instanceof Date": copy.customer.joined instanceof Date,
    'typeof copy.id === "bigint"': typeof copy.id === "bigint",
    'Object.hasOwn(copy, "note")': Object.hasOwn(copy, "note"),
  };
  const sample = `import assert from "node:assert/strict";
import { JSONY } from "@kibibox/jsony";

const customer = {
  name: "Alice",
  joined: new Date("2026-01-01T00:00:00Z"),
};

const order = {
  id: 2n ** 80n,
  customer,
  recipient: customer,
  note: undefined,
};

order.self = order;

const copy = JSONY.parse(JSONY.stringify(order));

assert.equal(copy.customer, copy.recipient);
assert.equal(copy.self, copy);
assert.ok(copy.customer.joined instanceof Date);
assert.equal(copy.id, order.id);
assert.ok(Object.hasOwn(copy, "note"));
assert.equal(copy.note, undefined);

console.log("All round-trip checks passed.");`;
  const features = [
    ["Ordinary JSON", "Keep plain trees readable without wrapping every field.", "compact"],
    ["Rich values", "Restore dates, large integers, maps and sets.", "plugins"],
    ["References and cycles", "Point two fields back to the same customer.", "graphs"],
    ["Binary formats", "Carry typed data in CBOR, MessagePack or BSON.", "formats"],
    ["External attachments", "Read metadata first and fetch bytes on demand.", "storage"],
    ["Custom types", "Give application values a versioned semantic identity.", "plugins"],
  ];
  return `<section class="hero"><div><div class="eyebrow">JavaScript serialization</div><h1>${site.name} <span>${site.slogan}</span></h1><p>${routes[0]!.description}</p>
<div class="actions"><a class="primary" href="${base}getting-started/">Get started →</a><a href="${base}playground/">Open playground</a></div>
<small>${states[site.state]}</small><p><a href="${site.repo}">View on GitHub ↗</a></p></div>
<div class="terminal"><div class="filename">order.mjs <span>Round trip</span></div>${code(sample, "js")}<div class="checks">${Object.entries(
    checks,
  )
    .map(([name, pass]) => {
      assert(pass);
      return "<div>✓ " + esc(name) + "</div>";
    })
    .join("")}</div></div></section>
<h2>What survives the round trip?</h2><div class="features">${features.map(([name, text, p]) => `<section><a href="${base}docs/${p}/">${name} ↗</a><p>${text}</p></section>`).join("")}</div>
<h2>Choose a transport</h2><p>Use compact text for inspectable records, annotated V1 to edit metadata, or a binary adapter for byte-oriented systems. For ordinary trees, native JSON may be enough. <a href="${base}docs/transports/">Compare formats →</a></p>
<h2>History</h2><p>Fedor Ilinykh began JSONY in 2017. Nine years of work shaped the open-source library maintained by KibiBox LLP. <a href="${base}docs/history/">Read the history →</a></p>`;
}
export function lab(graph = false) {
  return `<section class="lab" ${graph ? 'id="graph"' : ""}><noscript>Enable JavaScript for live comparisons.</noscript><div class="controls"><label>Example<select id="sample"></select></label><label ${graph ? "hidden" : ""}>Format<select id="format"></select></label><button id="reset">Reset</button></div>
<textarea hidden id="custom" maxlength="8192" aria-label="Ordinary JSON input">{"name":"Coffee","price":4.5}</textarea>
<output id="checks"></output>
<div class="panels">${[
    ["original", "Input graph"],
    ["restored", "Restored graph"],
    ["wire", graph ? "Compact JSONY" : "Serialized"],
    ["native", "Native JSON"],
  ]
    .map(
      ([id = "", name]) =>
        `<section><h3>${name} ${id === "wire" ? '<small id="size"></small>' : ""}</h3>${graph && ["original", "restored"].includes(id) ? '<div id="' + id + 'Map"></div>' : ""}<pre id="${id}" aria-label="${name}"></pre></section>`,
    )
    .join("")}</div></section>`;
}
export const storageLab = `<section class="lab"><noscript>Enable JavaScript for the provider demo.</noscript>
<div class="controls"><label>Payload<select id="payload"><option value="1024">1 KiB</option><option value="8192">8 KiB</option><option selected value="8193">8 KiB + 1 byte</option><option value="65536">64 KiB</option><option value="1048576">1 MiB</option></select></label>
<label>Threshold (bytes)<select id="threshold"><option>0</option><option selected>8192</option><option>65536</option></select></label>
<label>Retrieval<select id="policy"><option>lazy</option><option>reference</option><option>eager</option></select></label></div>
<output id="storageStatus"></output><button hidden id="load">Load attachment</button>
<dl id="stats"></dl><pre id="record" aria-label="Main document"></pre></section>`;
export const comparison =
  code(JSONY.stringify({ id: 42 }), "json") + code(JSON.stringify(js4y({ id: 42 })), "json");
