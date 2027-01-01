// FILE: website/src/build/check.ts
import { parse } from "parse5";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { routes, root, basePath, read, site } from "./config.ts";
import assert from "node:assert/strict";
export const hash = (data: Uint8Array | string) => createHash("sha256").update(data).digest("hex");
export const filename = (p: string) => (p.endsWith(".html") ? p : p + "index.html");
export function inspect(html: string) {
  const ids = new Set<string>(),
    links: string[] = [],
    entries = [];
  let entry = { section: "", id: "", text: "" };
  entries.push(entry);
  type Node = import("parse5").DefaultTreeAdapterMap["node"];
  function value(n: Node | undefined): string {
    return n && "value" in n ? n.value : "";
  }
  function visit(n: Node) {
    if (
      "tagName" in n &&
      ["header", "footer", "aside", "nav", "dialog", "script", "pre", "style"].includes(n.tagName)
    )
      return;
    if ("value" in n) entry.text += n.value + " ";
    if ("tagName" in n && /^h[2-6]$/.test(n.tagName) && n.attrs.some((a) => a.name === "id")) {
      entry = {
        section: n.childNodes
          .map((c) => value(c) || value("childNodes" in c ? c.childNodes[0] : undefined))
          .join("")
          .replace(/#$/, "")
          .trim(),
        id: n.attrs.find((a) => a.name === "id")!.value,
        text: "",
      };
      entries.push(entry);
    }
    if ("childNodes" in n) n.childNodes.forEach(visit);
  }
  function scan(n: Node) {
    if ("attrs" in n)
      for (const { name, value } of n.attrs) {
        if (name === "id") {
          assert(!ids.has(value), "Duplicate id " + value);
          ids.add(value);
        }
        if (["href", "src", "data-index"].includes(name) && n.attrs.every((a) => a.value !== "canonical")) {
          if (n.tagName === "a" && value.startsWith("https://")) continue;
          links.push(value);
        }
      }
    if ("childNodes" in n) n.childNodes.forEach(scan);
  }
  const doc = parse(html);
  scan(doc);
  visit(doc);
  return { links, ids, entries };
}
export function safe(dir = root) {
  for (const folder of [".dev-artifacts", dir]) {
    assert(!fs.lstatSync(folder, { throwIfNoEntry: false })?.isSymbolicLink(), "Unsafe output root");
  }
}
export function check(dir = root, base = basePath()) {
  safe(dir);
  const required = new Set([
    ...routes.map((r) => filename(r.path)),
    "sitemap.xml",
    "robots.txt",
    "llms.txt",
    "capabilities.json",
    "notices.txt",
  ]);
  const folders = new Set(["assets"]);
  for (const f of required) {
    const parts = f.split("/");
    parts.pop();
    while (parts.length) {
      folders.add(parts.join("/"));
      parts.pop();
    }
  }
  const assets = new Set([
    "lab.js",
    "site.js",
    "storage.js",
    "bench.js",
    "results.json",
    "results.csv",
    "site.css",
    "pronunciation.mp3",
    "mark.svg",
    "social.svg",
    "search.json",
  ]);
  const pages = new Map<string, ReturnType<typeof inspect>>(),
    files: { path: string; bytes: number; gzip: number; digest: string }[] = [],
    links: { file: string; link: string }[] = [];
  function walk(prefix: string) {
    for (const name of fs.readdirSync(dir + "/" + prefix).sort()) {
      const f = prefix + name,
        src = dir + "/" + f,
        stat = fs.lstatSync(src);
      if (stat.isDirectory()) {
        assert(folders.delete(f), "Forbidden directory " + f);
        walk(f + "/");
        continue;
      }
      assert(stat.isFile() && stat.nlink === 1, "Unsafe file " + f);
      const bytes = fs.readFileSync(src),
        digest = hash(bytes),
        content = bytes.toString();
      if (!required.delete(f)) {
        const m = /^assets\/([a-z]+)\.([a-f0-9]{16})\.([a-z0-9]+)$/.exec(f);
        assert(m && m[2] === digest.slice(0, 16) && assets.delete(m[1] + "." + m[3]), "Forbidden asset " + f);
      }
      assert(
        !/\/Users\/|\/home\/|[A-Z]:\\\\Users\\\\|AGENTS\.md|CODE-REVIEW-LEVEL|-----BEGIN [^\n]*PRIVATE KEY|gh[pousr]_[a-zA-Z0-9]{30}|github_pat_|AKIA[A-Z0-9]{16}|\.dev-artifacts\/.*\/runs\/|attack-report|experiments\/jsony|sourceMappingURL/.test(
          content,
        ),
        "Unsafe content " + f,
      );
      if (f.endsWith(".mp3")) {
        assert(fs.lstatSync("docs/sound/JSONY.mp3").isFile());
        assert.equal(digest, "7a27c264350cf62a5ae96b12efee97e651423a4f17371c72c94803d9fe1c16c3");
        assert.deepEqual(bytes, fs.readFileSync("docs/sound/JSONY.mp3"));
      }
      if (f === "index.html" || f === "docs/faq/index.html") {
        assert(content.includes("<strong>JAY</strong>-suh-nee"));
        assert(content.includes('aria-label="Listen to JSONY pronunciation"'));
        assert(!content.includes("autoplay"));
      }
      if (f.endsWith(".js")) assert(!/\beval\(|new Function\(/.test(content), "Dynamic code " + f);
      if (f.endsWith(".css")) assert(!/url\(|@import/i.test(content), "Register CSS resources before use");
      if (f.endsWith(".html")) {
        const route = routes.find((r) => filename(r.path) === f);
        assert(route);
        assert(content.includes('rel="canonical" href="' + site.origin + base + route.path + '"'));
        if (site.state === "private-preview") assert(content.includes("noindex,nofollow"));
        pages.set(f, inspect(content));
      }
      files.push({ path: f, bytes: bytes.length, gzip: gzipSync(bytes).length, digest });
    }
  }
  walk("");
  assert(
    !required.size && !assets.size && !folders.size,
    "Missing output " + [...required, ...assets, ...folders],
  );
  const paths = new Set(files.map((f) => f.path));
  for (const [file, page] of pages)
    for (const link of page.links) {
      const url = new URL(link, site.origin + base + file);
      assert(url.origin === site.origin && url.pathname.startsWith(base), link);
      const rel = url.pathname.slice(base.length),
        target = rel.endsWith("/") || !rel ? rel + "index.html" : rel;
      assert(
        paths.has(target) && (!url.hash || pages.get(target)?.ids.has(decodeURIComponent(url.hash.slice(1)))),
        file + " → " + link,
      );
      links.push({ file, link });
    }
  const search = JSON.parse(read(dir + "/" + files.find((f) => f.path.startsWith("assets/search."))!.path));
  for (const { url } of search) {
    const [route, id] = url.split("#");
    const page = pages.get(filename(route.slice(base.length)));
    assert(route.startsWith(base) && page && (!id || page.ids.has(id)), url);
  }
  const sitemap = read(dir + "/sitemap.xml");
  for (const r of routes.filter((r) => r.file))
    assert(sitemap.includes("<loc>" + site.origin + base + r.path + "</loc>"));
  return { files, links };
}
if (import.meta.main) console.log(check().links.length, "internal links and assets checked");
