// FILE: scripts/publish.ts
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { setTimeout as delay } from "node:timers/promises";
import { registry, version, workspace } from "./release.ts";

const order = ["core", "cbor", "msgpack", "bson"] as const;
const directory = path.resolve(".dev-artifacts/packages");
const read = (file: string) => JSON.parse(fs.readFileSync(file, "utf8"));
const hash = (bytes: Buffer) => "sha512-" + createHash("sha512").update(bytes).digest("base64");
export type Artifact = {
  name: string;
  file: string;
  size: number;
  sha256: string;
  integrity: string;
  dependencies: Record<string, string>;
};

export function checkVersion(value: string) {
  assert(
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value) &&
      value.split(".").every((n) => Number.isSafeInteger(Number(n))),
    "latest requires stable major.minor.patch SemVer",
  );
}

function verifyFile(item: Artifact) {
  assert(fs.lstatSync(item.file).isFile(), item.name);
  const bytes = fs.readFileSync(item.file);
  assert.equal(bytes.length, item.size, item.name + " size mismatch");
  assert.equal(hash(bytes), item.integrity, item.name + " unverified archive");
  assert.equal(createHash("sha256").update(bytes).digest("hex"), item.sha256, item.name);
}

// The adapter suite packs, inspects and independently installs these exact files.
function verifiedArchives(version: string): Artifact[] {
  const report = read(path.join(directory, "packages.json"));
  return order.map((id) => {
    const pkg = read("packages/" + id + "/package.json");
    const file = path.join(directory, pkg.name.slice(1).replace("/", "-") + "-" + version + ".tgz");
    const item = {
      name: pkg.name,
      file,
      size: report[id].archive,
      integrity: report[id].integrity,
      sha256: createHash("sha256").update(fs.readFileSync(file)).digest("hex"),
      dependencies: pkg.dependencies ?? {},
    };
    assert.equal(report[id].version, version);
    assert.deepEqual(report[id].dependencies, item.dependencies);
    verifyFile(item);
    return item;
  });
}

type Metadata = {
  name: string;
  version: string;
  dependencies?: Record<string, string>;
  dist: { integrity: string; tarball: string };
};
type Listing = { name: string; versions: Record<string, Metadata>; "dist-tags": { latest?: string } };
type Publisher = {
  user: string;
  member: boolean;
  rights: Record<string, string>;
  owned: Record<string, string>;
};
type Registry = {
  listing(name: string): Promise<Listing | undefined>;
  download(url: string): Promise<Buffer | undefined>;
  publish(item: Artifact): void;
};

// A public read must work without the publisher's credentials.
async function publicRead(url: string) {
  assert.equal(new URL(url).origin, new URL(registry).origin);
  return fetch(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(30000) });
}
const npmRegistry: Registry = {
  async listing(name) {
    const res = await publicRead(registry + name.replace("/", "%2f"));
    if (res.status === 404) return undefined;
    assert(res.ok, name + " registry HTTP " + res.status);
    return (await res.json()) as Listing;
  },
  async download(url) {
    const res = await publicRead(url);
    if (res.status === 404) return undefined;
    assert(res.ok, "Public tarball HTTP " + res.status);
    return Buffer.from(await res.arrayBuffer());
  },
  publish(item) {
    const result = spawnSync(
      "npm",
      [
        "publish",
        item.file,
        "--ignore-scripts",
        "--workspaces=false",
        "--registry=" + registry,
        "--access=public",
        "--tag=latest",
      ],
      { stdio: "inherit" },
    );
    assert.equal(result.status, 0, "npm publish failed for " + item.name);
  },
};

async function present(client: Registry, item: Artifact, version: string, publisher?: Publisher) {
  const doc = await client.listing(item.name);
  if (!doc) {
    if (!publisher) return false;
    assert(
      !Object.hasOwn(publisher.owned, item.name) && !Object.hasOwn(publisher.rights, item.name),
      item.name + " is not publicly readable",
    );
    assert(publisher.member, "No permission to create " + item.name);
    return false;
  }
  assert.equal(doc.name, item.name);
  if (publisher) assert.equal(publisher.rights[item.name], "read-write", "No write access to " + item.name);
  const existing = doc.versions[version];
  if (!existing) {
    if (!publisher) return false;
    const latest = doc["dist-tags"].latest;
    if (latest) {
      checkVersion(latest);
      const parts = version.split(".").map(Number);
      const difference = latest
        .split(".")
        .map((n, i) => parts[i]! - Number(n))
        .find((n) => n !== 0);
      assert(difference && difference > 0, item.name + " would roll back latest");
    }
    return false;
  }
  assert.equal(existing.name, item.name);
  assert.equal(existing.version, version);
  assert.equal(existing.dist.integrity, item.integrity, item.name + " registry integrity conflict");
  assert.deepEqual(
    existing.dependencies ?? {},
    item.dependencies,
    item.name + " registry dependency mismatch",
  );
  assert.equal(doc["dist-tags"].latest, version, item.name + " latest tag mismatch");
  const bytes = await client.download(existing.dist.tarball);
  // A known version with a missing archive must never be treated as safe to publish.
  if (!bytes) {
    assert(!publisher, item.name + " published archive not yet available");
    return false;
  }
  assert.equal(hash(bytes), item.integrity, item.name + " public bytes differ");
  return true;
}

export function preflight(status: string, configured: string, scope: string, verify: () => void) {
  assert(!status, "Dirty working tree. Commit or remove pending changes before release.");
  assert.equal(configured, registry, "Unexpected npm registry");
  assert(scope === "undefined" || scope === registry, "Unexpected @kibibox registry");
  checkVersion(version);
  verify();
}

export async function release(
  items: Artifact[],
  publisher: Publisher,
  client: Registry,
  confirm?: () => Promise<boolean>,
  record: (message: string) => void = console.log,
  target = version,
  wait: () => Promise<void> = () => delay(10000),
) {
  assert(publisher.user, "Missing npm authentication");
  assert.deepEqual(
    items.map((p) => p.name),
    order.map((id) => "@kibibox/jsony" + (id === "core" ? "" : "-" + id)),
  );
  const done = new Set<string>();
  try {
    for (const item of items) {
      verifyFile(item);
      if (await present(client, item, target, publisher)) done.add(item.name);
    }
    record(`JSONY ${target} | ${registry} | ${publisher.user} | public | latest`);
    for (const item of items)
      record(
        `${done.has(item.name) ? "skip" : "publish"} ${item.name} ${item.size} bytes SHA-256 ${item.sha256} ${item.integrity}`,
      );
    if (!confirm || done.size === items.length) return;
    assert(await confirm(), "Publication not confirmed");
    for (const item of items) {
      if (done.has(item.name)) continue;
      verifyFile(item);
      if (!(await present(client, item, target, publisher))) {
        verifyFile(item);
        record("Attempting " + item.name);
        client.publish(item);
        // Retry public reads only. Never retry an ambiguous write.
        for (let attempt = 0; ; attempt++) {
          if (await present(client, item, target)) break;
          assert(attempt < 60, item.name + " not yet visible on npm");
          if (attempt % 6 === 0) record("Waiting for public metadata and archive for " + item.name);
          await wait();
        }
      }
      done.add(item.name);
      record("Verified " + item.name);
    }
  } catch (error) {
    record("Verified complete: " + ([...done].join(", ") || "none"));
    record(
      "Pending or unverified: " +
        items
          .filter((p) => !done.has(p.name))
          .map((p) => p.name)
          .join(", "),
    );
    throw error;
  }
}

function npm(...args: string[]) {
  const result = spawnSync("npm", args, { encoding: "utf8" });
  if (result.status !== 0) {
    const code = result.stderr?.match(/\bE[A-Z0-9_]{3,}\b/)?.[0] ?? "command failed";
    throw Error(
      `npm ${args[0]}: ${code}` + (args[0] === "whoami" ? ". Run npm login for the public registry." : ""),
    );
  }
  return result.stdout.trim();
}
export function nextPatch(current: string) {
  checkVersion(current);
  const [major, minor, patch] = current.split(".");
  const next = major + "." + minor + "." + (Number(patch) + 1);
  checkVersion(next);
  return next;
}

const manifests = order.map((id) => "packages/" + id + "/package.json");
const guides = [
  "README.md",
  "llms.txt",
  "packages/core/docs/ai-integration.md",
  ...order.slice(1).map((id) => "packages/" + id + "/README.md"),
];
const files = [
  ...manifests,
  ...guides,
  "package-lock.json",
  "CHANGELOG.md",
  "packages/core/README.md",
  "packages/core/docs/capabilities.json",
];

export function prepare(base: string, target: string) {
  assert.equal(target, nextPatch(version));
  const file = (name: string) => path.join(base, name);
  const save = (name: string, data: unknown) =>
    fs.writeFileSync(file(name), JSON.stringify(data, null, 2) + "\n");
  const lock = read(file("package-lock.json"));
  for (const name of manifests) {
    const pkg = read(file(name));
    const entry = lock.packages[path.dirname(name)];
    assert.equal(pkg.version, version);
    pkg.version = entry.version = target;
    if (pkg.dependencies) pkg.dependencies["@kibibox/jsony"] = entry.dependencies["@kibibox/jsony"] = target;
    save(name, pkg);
  }
  save("package-lock.json", lock);
  for (const name of guides) {
    const body = fs.readFileSync(file(name), "utf8");
    assert(body.includes(version), name);
    fs.writeFileSync(file(name), body.replaceAll(version, target));
  }
  const log = file("CHANGELOG.md");
  const history = fs.readFileSync(log, "utf8");
  assert(history.startsWith("# Changelog\n\n## " + version + " "));
  fs.writeFileSync(
    log,
    history.replace("# Changelog\n", "# Changelog\n\n## " + target + " — Patch release\n"),
  );
}

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
const gh = (...args: string[]) => execFileSync("gh", args, { encoding: "utf8" }).trim();
const repo = "kibibox/jsony";
const status = () => git("status", "--porcelain", "--untracked-files=all");
const head = () => git("rev-parse", "HEAD");
const remote = (ref: string) => git("ls-remote", "--refs", "origin", ref).split(/\s/)[0];
type Pending = { target: string; parent: string; tree: string; items: Artifact[] };

export async function verifyLiveDocs(target: string, get: (route: string) => Promise<string>) {
  for (const route of ["", "docs/", "getting-started/", "benchmarks/"]) {
    const html = await get(route);
    assert(html.includes("<small>v" + target + "</small>"), "Stale Pages version on /" + route);
    if (route === "getting-started/") {
      for (const suffix of ["", "-cbor", "-msgpack", "-bson"])
        assert(html.includes("kibibox-jsony" + suffix + "-" + target + ".tgz"), "Stale archive instructions");
    }
  }
  assert.equal((await get("llms.txt")).split("\n")[0], "# JSONY " + target);
  assert.equal(JSON.parse(await get("capabilities.json")).version, target);
}

async function deployDocs(commit: string, target: string) {
  type Run = { databaseId: number; status: string; conclusion: string | null };
  const list = (): Run[] =>
    JSON.parse(
      gh(
        "run",
        "list",
        "-R",
        repo,
        "--workflow",
        "pages.yml",
        "--event",
        "workflow_dispatch",
        "--commit",
        commit,
        "--json",
        "databaseId,status,conclusion",
      ),
    );
  const previous = new Set(list().map((run) => run.databaseId));
  const output = gh("workflow", "run", "pages.yml", "-R", repo, "--ref", "main");
  const id = output.match(/\/actions\/runs\/(\d+)/)?.[1];
  console.log("Waiting for Pages deployment", output);
  for (let attempt = 0; ; attempt++) {
    assert(attempt < 90, "Pages deployment timed out");
    const run = list().find((r) => (id ? String(r.databaseId) === id : !previous.has(r.databaseId)));
    if (run?.status === "completed") {
      assert.equal(run.conclusion, "success", "Pages deployment did not succeed");
      break;
    }
    await delay(10000);
  }
  for (let attempt = 0; ; attempt++) {
    try {
      await verifyLiveDocs(target, async (route) => {
        const response = await fetch("https://kibibox.github.io/jsony/" + route, {
          redirect: "error",
          cache: "no-store",
          signal: AbortSignal.timeout(15000),
        });
        assert(response.ok, "Public docs HTTP " + response.status + " on /" + route);
        return response.text();
      });
      return;
    } catch (error) {
      if (attempt >= 40) throw error;
      await delay(15000);
    }
  }
}

async function main() {
  assert.deepEqual(process.argv.slice(2), ["publish"]);
  assert.equal(git("branch", "--show-current"), "main");
  preflight(status(), npm("config", "get", "registry"), npm("config", "get", "@kibibox:registry"), workspace);
  for (const args of [[], ["--push"]])
    assert.match(
      git("remote", "get-url", ...args, "--all", "origin"),
      /^(?:git@github(?:\.com|-kibibox):|https:\/\/github\.com\/)kibibox\/jsony(?:\.git)?$/,
    );
  assert.equal(gh("repo", "view", repo, "--json", "url", "--jq", ".url"), "https://github.com/" + repo);
  const upstream = gh("api", "repos/" + repo + "/commits/main", "--jq", ".sha");
  assert.equal(remote("refs/heads/main"), upstream);
  const user = npm("whoami", "--registry=" + registry);
  assert(user, "Missing npm authentication");
  const rights = JSON.parse(npm("access", "list", "packages", user, "--registry=" + registry, "--json"));
  const record = git("rev-parse", "--git-path", "jsony-release");
  const pending: Pending | undefined = fs.existsSync(record + "/pending.json")
    ? read(record + "/pending.json")
    : undefined;
  const target = pending?.target ?? nextPatch(version);
  const tag = "v" + target;
  const parent = pending?.parent ?? head();
  const message = "Release JSONY " + tag;
  assert(upstream === parent || upstream === head(), "Unexpected remote main");
  if (pending) {
    assert.equal(version, target);
    assert.equal(git("rev-parse", "HEAD^{tree}"), pending.tree);
    assert.equal(git("rev-parse", "HEAD^"), parent);
  } else {
    assert(!remote("refs/tags/" + tag) && !git("tag", "--list", tag), "Tag exists");
    for (const file of manifests) {
      const { name } = read(file);
      assert.equal(rights[name], "read-write", name);
      const doc = await npmRegistry.listing(name);
      assert(doc && !doc.versions[target], name + " conflict or unavailable");
      assert.equal(doc["dist-tags"].latest, version, name + " unexpected latest");
    }
  }
  const expected = head();
  console.log(pending ? "Resume" : "Prepare", target, registry, user, "public latest");
  assert(process.stdin.isTTY && process.stdout.isTTY, "Interactive confirmation required");
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    assert.equal(await prompt.question("Type publish " + target + " to confirm: "), "publish " + target);
  } finally {
    prompt.close();
  }
  assert(!status() && head() === expected);
  if (!pending) {
    prepare(".", target);
    execFileSync("npm", ["run", "build"], { stdio: "inherit" });
    const items = verifiedArchives(target);
    fs.mkdirSync(record, { mode: 0o700 });
    for (const item of items) {
      const copy = path.join(record, path.basename(item.file));
      fs.copyFileSync(item.file, copy);
      item.file = copy;
      verifyFile(item);
    }
    git("add", "--", ...files);
    assert.equal(git("diff", "--name-only"), "");
    assert.equal(head(), parent);
    const tree = git("write-tree");
    fs.writeFileSync(record + "/pending.json", JSON.stringify({ target, parent, tree, items }));
    git("commit", "-m", message);
  }
  const state: Pending = read(record + "/pending.json");
  const commit = head();
  assert.equal(git("rev-parse", "HEAD^{tree}"), state.tree);
  assert.equal(git("rev-parse", "HEAD^"), parent);
  const unchanged = () => assert(!status() && head() === commit && remote("refs/heads/main") === commit);
  const publisher = { user, rights, member: false, owned: {} };
  await release(state.items, publisher, npmRegistry, undefined, console.log, target);
  if (upstream !== commit) git("push", "origin", commit + ":refs/heads/main");
  unchanged();
  await release(
    state.items,
    publisher,
    {
      ...npmRegistry,
      publish(item) {
        unchanged();
        assert.equal(npm("whoami", "--registry=" + registry), user);
        verifyFile(item);
        npmRegistry.publish(item);
      },
    },
    async () => true,
    console.log,
    target,
  );
  unchanged();
  if (!git("tag", "--list", tag)) git("tag", "-a", tag, commit, "-m", message);
  assert.equal(git("rev-parse", tag + "^{commit}"), commit);
  const ref = "refs/tags/" + tag;
  if (!remote(ref)) git("push", "origin", ref);
  assert.equal(remote(ref), git("rev-parse", ref));
  if (
    !gh("release", "list", "-R", repo, "--limit", "100", "--json", "tagName", "--jq", ".[].tagName")
      .split("\n")
      .includes(tag)
  )
    gh(
      "release",
      "create",
      tag,
      "-R",
      repo,
      "--verify-tag",
      "--generate-notes",
      "--title",
      "JSONY " + target,
    );
  await deployDocs(commit, target);
  unchanged();
  fs.renameSync(record, record + "-" + target);
  console.log("Published", tag, "and verified live documentation");
}
if (import.meta.main)
  main().catch((error: unknown) => {
    console.error("RELEASE BLOCKED", error instanceof Error ? error.message : "Unknown error");
    process.exitCode = 1;
  });
