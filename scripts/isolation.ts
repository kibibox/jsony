// FILE: scripts/isolation.ts
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { archive, workspace } from "./release.ts";

const family = /^@kibibox\/jsony(?:-(?:bson|cbor|msgpack))?$/;
function dependency(name: string, spec: unknown) {
  if (name.startsWith("@kibibox/")) assert(family.test(name), name);
  // Registry versions, ranges and tags only. Reject aliases, Git and filesystem specs.
  assert(typeof spec === "string" && /^[\w*~^<>=|.+ -]+$/.test(spec) && !spec.startsWith("."), name);
}

export function inspect(file: string, text: string) {
  assert(
    !/(^|\/)(?:\.env(?:\..*)?|\.npmrc|.*\.(?:tgz|zip|pem|key)|(?:chat|agent|assistant)[-_](?:history|transcript|session).*|transcripts?)(?:\/|$)/i.test(
      file,
    ),
    file,
  );
  assert(
    !/(?:\/(?:Users|home)\/[^/\s"']+\/|[a-z]:[\\/]+Users[\\/]+|https?:\/\/[^/\s]+\.(?:internal|local|corp)\b)/i.test(
      text,
    ),
    file,
  );
  assert(!/^#{0,3}\s*(?:User|Human):[\s\S]*?^#{0,3}\s*Assistant:/im.test(text), file);
  const portable = (source: string) => {
    const value = decodeURIComponent(source).replaceAll("\\", "/");
    assert(!/^(?:\/|\w+:)/.test(value), file);
    assert(!/^\.\.(?:\/|$)/.test(path.posix.join(path.posix.dirname(file), value)), file);
  };
  if (file.endsWith(".map")) {
    const map = JSON.parse(text);
    for (const source of map.sources) {
      assert(!/^(?:[\\\/]|\w+:)/.test(source), file);
      portable(path.posix.join(map.sourceRoot || ".", source));
    }
  }
  if (/\.[cm]?[jt]sx?$/.test(file)) {
    for (const [, spec] of text.matchAll(/\b(?:from\s*|import\s*(?:\(\s*)?|require\(\s*)["']([^"']+)["']/g)) {
      if (spec!.startsWith("@kibibox/")) assert(family.test(spec!.split("/").slice(0, 2).join("/")), file);
      if (/^(?:[./\\]|file:|[a-z]:[\\/])/i.test(spec!)) portable(spec!);
    }
  }
  if (!/(^|\/)package(-lock)?\.json$/.test(file)) return;
  const doc = JSON.parse(text);
  if (doc.publishConfig?.registry)
    assert.equal(doc.publishConfig.registry, "https://registry.npmjs.org/", file);
  for (const [key, entry] of Object.entries<Record<string, unknown>>(doc.packages ?? { "": doc })) {
    const installed = key.split("node_modules/").at(-1)!;
    if (installed.startsWith("@kibibox/")) assert(family.test(installed), key);
    if (entry.link) {
      assert(/^packages\/(core|cbor|msgpack|bson)$/.test(String(entry.resolved)), key);
      assert(family.test(key.slice("node_modules/".length)), key);
    } else if (entry.resolved || key.includes("node_modules/")) {
      assert(String(entry.resolved).startsWith("https://registry.npmjs.org/") && entry.integrity, key);
    }
    for (const field of [
      "dependencies",
      "devDependencies",
      "optionalDependencies",
      "peerDependencies",
      "overrides",
      "resolutions",
    ])
      for (const [name, spec] of Object.entries(entry[field] ?? {})) dependency(name, spec);
  }
}

if (import.meta.main) {
  workspace();
  const files = new Set<string>();
  // Include dotfiles in source archives and force-added files in Git checkouts.
  function walk(dir: string) {
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.posix.join(dir, item.name);
      if ([".git", ".idea", ".dev-artifacts"].includes(file) || item.name === "node_modules") continue;
      assert(!item.isSymbolicLink(), file);
      if (item.isDirectory()) walk(file);
      else files.add(file);
    }
  }
  walk(".");
  if (fs.existsSync(".git"))
    for (const file of execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0"))
      if (file) files.add(file);
  for (const file of files) inspect(file, fs.readFileSync(file, "utf8"));
  const packs = JSON.parse(
    execFileSync("npm", ["pack", "--workspaces", "--dry-run", "--ignore-scripts", "--json"], {
      encoding: "utf8",
    }),
  );
  for (const pack of packages(packs))
    archive(
      pack.name.split("-")[1] ?? "core",
      pack.files.map((f) => f.path),
    );
  console.log("Source and package isolation verified");
}

// npm 11 returns an array. npm 12 keys the same records by package name.
type Pack = { name: string; files: { path: string }[] };
export function packages(result: Pack[] | Record<string, Pack>) {
  const packs = Object.values<Pack>(result);
  assert.deepEqual(
    packs.map((p) => p.name).sort(),
    ["", "-bson", "-cbor", "-msgpack"].map((suffix) => "@kibibox/jsony" + suffix),
  );
  return packs;
}
