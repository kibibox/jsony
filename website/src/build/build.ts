// FILE: website/src/build/build.ts
import { benchmarkPage } from "./benchmarks.ts";
import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { read, basePath, root, routes, site, states, deployable } from "./config.ts";
import { compose, resolve } from "./content.ts";
import { layout } from "./components.ts";
import { safe, hash, check, filename, inspect } from "./check.ts";
import assert from "node:assert/strict";

export function clean() {
  safe();
  fs.rmSync(root, { recursive: true, force: true });
}
export async function generate(base = basePath()) {
  basePath(base);
  const start = performance.now();
  assert(Object.hasOwn(states, site.state) && (site.state === "private-preview" || deployable()));
  clean();
  const assets: import("./config.ts").Assets = {},
    pages = [],
    index = [];
  function write(f: string, data: string | Uint8Array) {
    const dest = path.join(root, f);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, data);
  }
  function asset(name: string, ext: string, data: string | Uint8Array, key = name) {
    const f = "assets/" + name + "." + hash(data).slice(0, 16) + "." + ext;
    write(f, data);
    assets[key] = base + f;
  }
  for (const name of ["site", "lab", "storage", "bench"]) {
    const result = await build({
      entryPoints: ["website/src/client/" + name + ".ts"],
      bundle: true,
      platform: "browser",
      minify: true,
      write: false,
      target: "es2022",
      plugins: [
        {
          name: "static-readers",
          setup(ctx) {
            ctx.onLoad({ filter: /msgpackr\/unpack\.js$/ }, ({ path }) => {
              const original = read(path);
              const condition =
                "readObject.count++ > inlineObjectReadThreshold && spendCompiledKeys(structure)";
              assert(original.includes(condition));
              return { contents: original.replace(condition, "false") };
            });
          },
        },
      ],
    });
    asset(name, "js", result.outputFiles[0]!.contents);
  }
  asset(
    "site",
    "css",
    (await build({ entryPoints: ["website/src/site.css"], minify: true, write: false })).outputFiles[0]!
      .contents,
    "css",
  );
  const mark = read("website/src/assets/mark.svg");
  asset("pronunciation", "mp3", fs.readFileSync("docs/sound/JSONY.mp3"));
  asset("mark", "svg", mark);
  asset(
    "social",
    "svg",
    '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="100%" height="100%" fill="#173735"/>' +
      mark.replace("<svg ", '<svg x="920" y="146" width="184" height="184" ') +
      '<g fill="#d8f8ce" font-family="sans-serif"><text x="95" y="310" font-size="170">' +
      site.name +
      '</text><text x="100" y="440" font-size="60">' +
      site.slogan +
      "</text></g></svg>",
  );
  const benchmarks = benchmarkPage(asset, assets);
  for (const r of routes) {
    const { body, outline } = r.path === "benchmarks/" ? benchmarks : compose(r, base);
    pages.push({ r, body, outline });
    if (!r.file) continue;
    for (const e of inspect(body).entries)
      index.push({
        title: r.title,
        section: e.section,
        text: (r.description + " " + e.text).replace(/\s+/g, " ").trim(),
        url: base + r.path + (e.id ? "#" + e.id : ""),
      });
  }
  asset("search", "json", JSON.stringify(index));
  const urls = [];
  for (const { r, body, outline } of pages) {
    const url = site.origin + base + r.path;
    write(filename(r.path), layout(r, body, outline, base, assets, url));
    if (r.file) urls.push("<url><loc>" + url + "</loc></url>");
  }
  write(
    "sitemap.xml",
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      urls.join("") +
      "</urlset>",
  );
  write(
    "robots.txt",
    "User-agent: *\n" +
      (site.state === "private-preview"
        ? "Disallow: " + base
        : "Allow: " + base + "\nSitemap: " + site.origin + base + "sitemap.xml") +
      "\n",
  );
  write("capabilities.json", read("packages/core/docs/capabilities.json"));
  write(
    "llms.txt",
    read("llms.txt").replace(/\]\(([^)]+)\)/g, (_, href) => {
      const to = resolve(href, "llms.txt", base);
      return "](" + (to.startsWith("/") ? site.origin : "") + to + ")";
    }),
  );
  write(
    "notices.txt",
    [
      "JSONY",
      read("LICENSE"),
      "Browser dependencies bundled and minified. The optional msgpackr runtime compiler is disabled.",
      ...["cborg/LICENSE", "msgpackr/LICENSE", "bson/LICENSE.md"].flatMap((f) => [
        f.split("/")[0],
        read("node_modules/" + f),
      ]),
    ].join("\n\n"),
  );
  const report = check(root, base);
  const { files, links } = report;
  console.table(
    files.filter((f) => f.path.startsWith("assets/")).map(({ path, bytes, gzip }) => ({ path, bytes, gzip })),
  );
  console.log(
    base,
    pages.length,
    "HTML pages,",
    Object.keys(assets).length,
    "assets,",
    new Set(routes.map((r) => r.group).filter(Boolean)).size,
    "documentation groups,",
    files.reduce((a, f) => a + f.bytes, 0),
    "bytes,",
    links.length,
    "links OK,",
    Math.round(performance.now() - start),
    "ms",
  );
  return report;
}
if (import.meta.main) {
  if (process.argv.includes("--clean")) clean();
  else await generate();
}
