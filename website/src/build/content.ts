// FILE: website/src/build/content.ts
import { Marked } from "marked";
import { posix as path } from "node:path";
import { site, routes, read, states } from "./config.ts";
import { code, esc, comparison, home, lab, storageLab } from "./components.ts";
const root = site.repo + "/blob/main/";
const sources = new Map(routes.filter((r) => r.file).map((r) => [r.file, r.path]));
sources.set("README.md", "getting-started/");
sources.set("packages/core/README.md", "getting-started/");
sources.set("packages/core/SECURITY.md", "docs/security/");
sources.set("packages/core/docs/capabilities.json", "capabilities.json");
export function resolve(href: string, file: string, base: string) {
  if (href.startsWith("#")) return href;
  if (href.startsWith("https://") && !href.startsWith(root)) return href;
  if (/^(?:\w+:|\/)/.test(href) && !href.startsWith(root)) throw Error(href);
  const [name = "", id] = href.split("#");
  const target = name.startsWith(root) ? name.slice(root.length) : path.join(path.dirname(file), name);
  if (target.startsWith("..") || /report\.md|AGENTS|hypotheses/i.test(target)) throw Error(target);
  if (target === "README.md" && id === "license") return base + "docs/license/";
  return (sources.has(target) ? base + sources.get(target) : root + target) + (id ? "#" + id : "");
}
export function markdown(text: string, file: string, base: string) {
  const ids = new Set(),
    outline: string[] = [];
  const parser = new Marked<string, string>({
    renderer: {
      html(token) {
        // TypeScript signatures in prose can contain tag-shaped type parameters.
        return token.text.startsWith("<!--") ? "" : esc(token.text);
      },
      image() {
        throw Error("Images require explicit registration");
      },
      link(token) {
        return (
          '<a href="' +
          esc(resolve(token.href, file, base)) +
          '">' +
          this.parser.parseInline(token.tokens) +
          "</a>"
        );
      },
      heading(token) {
        const label = token.text.replaceAll("`", ""),
          slug =
            label
              .toLowerCase()
              .replace(/[^a-z0-9 ]/g, "")
              .trim()
              .replace(/ +/g, "-") || "section";
        let id = slug,
          i = 1;
        while (ids.has(id)) id = slug + "-" + i++;
        ids.add(id);
        if (token.depth <= 2) outline.push('<a href="#' + id + '">' + esc(label) + "</a>");
        const tag = "h" + Math.max(2, token.depth);
        return (
          "<" +
          tag +
          ' id="' +
          id +
          '">' +
          this.parser.parseInline(token.tokens) +
          ' <a class="anchor" aria-label="Link to ' +
          esc(label) +
          '" href="#' +
          id +
          '">#</a></' +
          tag +
          ">"
        );
      },
      code(token) {
        return code(token.text, token.lang);
      },
      table(token) {
        return (
          '<div class="scroll" tabindex="0">' + Object.getPrototypeOf(this).table.call(this, token) + "</div>"
        );
      },
    },
  });
  return { body: parser.parse(text, { async: false }), outline: outline.join("") };
}
function section(name: string) {
  const part = read("README.md").split("## " + name + "\n")[1];
  if (!part) throw Error(name);
  return "## " + name + "\n" + part.split("\n## ")[0]!.replace(/```mermaid[^]*?```/g, "");
}
type Figure = [string, string, string, string, boolean?, boolean?];
const figures: Record<string, Figure[]> = {
  "docs/": [["Object", "JSONY text", "New object", "Stringify writes text. Parse restores the value."]],
  "docs/graphs/": [
    ["buyer", "Customer", "recipient", "Both properties reach one customer.", true],
    ["Order", "self", "Same order", "Following self returns to the original node."],
  ],
  "docs/annotated/": [
    ["Compact", "Value", "Annotated", "Compact marks exceptions. V1 marks every node.", false, true],
  ],
  "docs/formats/": [
    [
      "JS graph",
      "Adapter",
      "Bytes",
      "Choose CBOR, MessagePack or BSON and decode with the matching adapter.",
    ],
  ],
  "docs/dictionaries/": [
    [
      "Long key",
      "Manifest",
      "Key code",
      "A shared mapping replaces property names while leaving values intact.",
    ],
  ],
  "docs/storage/": [
    [
      "File bytes",
      "Provider",
      "ID in text",
      "The provider stores the bytes separately. The main document carries its ID.",
    ],
    [
      "Eager: get",
      "Ref: ID only",
      "Lazy: load()",
      "Only eager reads immediately. Lazy retrieval waits for an explicit call.",
      false,
      true,
    ],
  ],
};
function figure([a, b, c, desc, inward, parallel]: Figure) {
  return `<figure><svg role="img" aria-label="${a}, ${b}, ${c}. ${desc}" viewBox="0 0 360 58">${[a, b, c].map((s, i) => `<rect x="${i * 129 + 1}" y="6" width="100" height="46" rx="7"/><text x="${i * 129 + 51}" y="33">${s}</text>`).join("")}${parallel ? "" : '<text x="115" y="34">→</text><text x="245" y="34">' + (inward ? "←" : "→") + "</text>"}</svg><figcaption>${desc}</figcaption></figure>`;
}
export function compose(page: import("./config.ts").Route, base: string): { body: string; outline?: string } {
  const { path: p, file } = page;
  if (!p) return { body: home(base) };
  if (!file)
    return {
      body:
        '<p>This address does not match a guide. <a href="' +
        base +
        'docs/">Browse documentation</a> or <a href="' +
        base +
        '">return home</a>.</p>',
    };
  if (p === "playground/")
    return {
      body:
        '<p>Compare formats locally. Matching node numbers within a graph mean shared identity. Copy captures the displayed preview.</p><h2 class="sr">Compare round trips</h2>' +
        lab() +
        '<p>Explore <a href="' +
        base +
        'docs/graphs/">cycles</a> or <a href="' +
        base +
        'docs/storage/">external attachments</a>.</p>',
    };
  let text = read(file)
    .replace(/^<!--.*-->$/gm, "")
    .replace(/^# .+$/m, "")
    .replace(" Follow [the core maintainer rules](packages/core/AGENTS.md).", "")
    .replace(
      /See \[plugin policies\][^]*?identity limits\./,
      "See [plugin policies](plugins.md) for consumption and identity limits.",
    );
  let intro = (figures[p] || []).map(figure).join(""),
    end = "";
  if (p === "getting-started/") {
    intro = "<blockquote>" + states[site.state] + "</blockquote>";
    text = [
      "Install from npm",
      "Install from source",
      "First round trip (JavaScript)",
      "Why JSONY?",
      "Ordinary JSON stays ordinary",
    ]
      .map(section)
      .join("\n\n");
  }
  if (p === "docs/history/") text = section("History") + "\n\n" + section("Why JSONY?");
  if (p === "docs/transports/") text = section("Choose a transport");
  if (p === "docs/license/") return { body: "<pre>" + esc(read(file)) + "</pre>" };
  if (p === "docs/graphs/") end = lab(true);
  if (p === "docs/storage/")
    intro =
      "<h2>Attachment explorer</h2><p>Each change creates a fresh memory provider. Only payloads larger than the threshold move outside the document. Total stored counts the document and external bytes. This experiment measures no network latency.</p>" +
      storageLab +
      intro;
  if (p === "docs/annotated/")
    intro += "<p>The same object in compact form and then annotated V1.</p>" + comparison;
  if (p === "benchmarks/")
    intro =
      "<blockquote>Historical measurements · RC2C on Apple M4, Node 26.14.0. These are separate experiments. A schema-specific converter can be faster than general restoration.</blockquote>";
  if (p === "docs/api/")
    end =
      '<p><a href="' +
      base +
      'capabilities.json">Machine-readable capabilities</a> · <a href="' +
      base +
      'llms.txt">Integration index</a></p>';
  if (p === "benchmarks/") {
    const table = new Marked().lexer(text).find((token) => token.type === "table");
    const rows = [0, 2, 4].map((i, j) => {
      if (!table || !("rows" in table)) throw Error("Missing benchmark table");
      const [, compact, native] = table.rows[i] ?? [];
      if (!compact || !native) throw Error("Missing benchmark row");
      return (
        '<tr><th scope="row">' +
        ["Ordinary · 1,000 rows", "Date + BigInt · 1,000 rows", "Connected · 100 rows"][j] +
        "</th><td>" +
        esc(compact.text) +
        "</td><td>" +
        esc(native.text) +
        "</td></tr>"
      );
    });
    intro +=
      '<div class="scroll" tabindex="0"><table><caption>Median round trip in milliseconds</caption><thead><tr><th>Fixture</th><th>Compact</th><th>Native solution</th></tr></thead><tbody>' +
      rows.join("") +
      "</tbody></table></div><p>Only the first row uses plain JSON. The other two native solutions add a conversion step to recover types or links.</p>";
    text = "## Reproduce the measurements\n\n" + text;
  }
  if (p === "docs/plugins/") {
    const example = read("examples/run.ts")
      .split("async plugins() {")[1]!
      .split("    const text = J.stringify")[0]!
      .trimEnd()
      .replace(/^    /gm, "");
    intro =
      "<h2>Register a Point</h2><p>This example gives Point its own identity and rejects malformed coordinates. Run it as a TypeScript ES module.</p>" +
      code(
        'import assert from "node:assert/strict";\nimport { defaultJSONYPlugins } from "@kibibox/jsony";\n' +
          example,
        "ts",
      );
  }
  const result = markdown(text, file, base);
  return { ...result, body: intro + result.body + end };
}
