// FILE: website/src/build/config.ts
import fs from "node:fs";
export const read = (f: string) => fs.readFileSync(f, "utf8");
const { version }: { version: string } = JSON.parse(read("packages/core/package.json"));
export const site = {
  name: "JSONY",
  slogan: "From memory to JSON and back.",
  version,
  repo: "https://github.com/kibibox/jsony",
  company: "https://kibibox.com",
  copyright: read("LICENSE").split("\n")[2]!,
  origin: "https://kibibox.github.io",
  base: "/jsony/",
  state: (process.env.JSONY_PAGES_STATE ?? "public-source") as keyof typeof states,
};
export function basePath(value = process.env.PAGES_BASE ?? site.base) {
  if (!/^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(value))
    throw Error("Expected / or a slash-delimited base ending in /");
  return value;
}
export const states = {
  "private-preview": "Private preview · Source access required. Packages are unpublished.",
  "public-source": "Install from npm when available or build from source.",
  "npm-prerelease": "npm install @kibibox/jsony@" + version,
  stable: "npm install @kibibox/jsony@" + version,
};
export function deployable() {
  return (
    Object.hasOwn(states, site.state) &&
    site.state !== "private-preview" &&
    (site.state === "public-source" || (site.state === "stable") === !version.includes("-"))
  );
}
const core = "packages/core/docs/";
const content = "website/src/content/";
export interface Route {
  path: string;
  title: string;
  file: string;
  group: string;
  description: string;
}
export type Assets = Record<string, string>;
const registry: [string, string, string, string, string][] = [
  [
    "",
    "Overview",
    "README.md",
    "",
    "Serialize rich JavaScript values, shared references, circular graphs and binary data while keeping ordinary JSON compact.",
  ],
  [
    "docs/",
    "Introduction",
    content + "intro.md",
    "Start here",
    "Choose the right entry point for values, documents and binary data.",
  ],
  [
    "getting-started/",
    "First round trip",
    "README.md",
    "Start here",
    "Install from source and restore an order in JavaScript and TypeScript.",
  ],
  [
    "docs/transports/",
    "Choose a transport",
    "README.md",
    "Start here",
    "Match your storage and interchange requirements to a codec.",
  ],
  [
    "docs/compact/",
    "Compact JSONY",
    "docs/compact-format.md",
    "Core concepts",
    "Read ordinary trees, special numbers, explicit undefined and BigInt.",
  ],
  [
    "docs/annotated/",
    "Annotated V1",
    "docs/annotated-format.md",
    "Core concepts",
    "Understand structural keys, metadata and annotated nodes.",
  ],
  [
    "docs/graphs/",
    "Identity and cycles",
    content + "graphs.md",
    "Core concepts",
    "Follow shared objects, self-references and mutual links through a round trip.",
  ],
  [
    "docs/notation/",
    "Notation",
    "docs/configuration.md",
    "Core concepts",
    "Choose a prefix and handle reserved fields.",
  ],
  [
    "docs/formats/",
    "Binary formats",
    "docs/formats.md",
    "Binary transports",
    "Compare CBOR, MessagePack and BSON profiles, backing buffers and limits.",
  ],
  [
    "docs/cbor/",
    "CBOR profile",
    "docs/binary.md",
    "Binary transports",
    "Understand CBOR byte strings and sequence framing.",
  ],
  [
    "docs/dictionaries/",
    "Shared dictionaries",
    "docs/dictionaries.md",
    "Binary transports",
    "Amortize repeated property names with a trusted manifest.",
  ],
  [
    "docs/interoperability/",
    "Independent readers",
    "docs/interoperability.md",
    "Binary transports",
    "Check which values survive a standard binary reader.",
  ],
  [
    "docs/storage/",
    "External storage",
    "docs/external-binary-storage.md",
    "Storage",
    "Select a provider, threshold and retrieval policy for attachments.",
  ],
  [
    "docs/files/",
    "Files and records",
    "docs/storage.md",
    "Storage",
    "Persist snapshots and independent records with version checks.",
  ],
  [
    "docs/plugins/",
    "Custom types and plugins",
    core + "plugins.md",
    "Extensibility",
    "Select semantic identities and implement graph-aware plugins.",
  ],
  [
    "docs/schema/",
    "Schema",
    core + "schema.md",
    "Extensibility",
    "Declare authoring intent and understand schema boundaries.",
  ],
  [
    "docs/api/",
    "API reference",
    core + "api.md",
    "Reference",
    "Explore public entries, adapters, errors and TypeScript contracts.",
  ],
  [
    "docs/document/",
    "Document API",
    core + "facade.md",
    "Reference",
    "Use JSONY.document to edit annotated data and materialize asynchronous values.",
  ],
  [
    "docs/integration/",
    "Integration guide",
    core + "ai-integration.md",
    "Reference",
    "Validate restored values and choose operation-local options.",
  ],
  [
    "docs/compatibility/",
    "Compatibility",
    "docs/compatibility.md",
    "Engineering",
    "Plan format migrations and upgrade matching packages.",
  ],
  [
    "docs/security/",
    "Security",
    "SECURITY.md",
    "Engineering",
    "Set resource budgets and validate untrusted input.",
  ],
  [
    "benchmarks/",
    "Benchmarks",
    "docs/rc2c.md",
    "Engineering",
    "Compare historical RC2C measurements under equivalent restoration requirements.",
  ],
  [
    "docs/faq/",
    "Questions and limits",
    content + "faq.md",
    "Engineering",
    "Review common integration mistakes and limitations.",
  ],
  [
    "docs/history/",
    "History",
    "README.md",
    "Project",
    "Explore nine years of development since JSONY began in 2017.",
  ],
  [
    "docs/contributing/",
    "Contributing",
    "CONTRIBUTING.md",
    "Project",
    "Run repository checks and prepare regression cases.",
  ],
  [
    "docs/license/",
    "MIT License",
    "LICENSE",
    "Project",
    "Read the copyright notice and terms for using JSONY.",
  ],
  [
    "docs/changes/",
    "Changelog",
    "CHANGELOG.md",
    "Project",
    `Explore the features of JSONY ${version}.`,
  ],
  [
    "playground/",
    "Playground",
    "website/src/client/lab.ts",
    "",
    "Compare six representations and inspect restored values locally.",
  ],
  ["404.html", "Page not found", "", "", "Find a new route through the JSONY documentation."],
];
export const routes: Route[] = registry.map(([path, title, file, group, description]) => ({
  path,
  title,
  file,
  group,
  description,
}));
export const nav = ["", "docs/", "playground/", "benchmarks/"];
export const root = ".dev-artifacts/website";
