// FILE: scripts/publish.ts
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { setTimeout as delay } from "node:timers/promises";
import { registry, version, workspace, validate } from "./release.ts";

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
function verifiedArchives(): Artifact[] {
  const report = read(path.join(directory, "packages.json"));
  return order.map((id) => {
    const pkg = read("packages/" + id + "/package.json");
    validate(id, pkg);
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
  download(url: string): Promise<Buffer>;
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

async function present(client: Registry, item: Artifact, publisher?: Publisher) {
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
  assert.equal(
    hash(await client.download(existing.dist.tarball)),
    item.integrity,
    item.name + " public bytes differ",
  );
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
      if (await present(client, item, publisher)) done.add(item.name);
    }
    record(`JSONY ${version} | ${registry} | ${publisher.user} | public | latest`);
    for (const item of items)
      record(
        `${done.has(item.name) ? "skip" : "publish"} ${item.name} ${item.size} bytes SHA-256 ${item.sha256} ${item.integrity}`,
      );
    if (!confirm || done.size === items.length) return;
    assert(await confirm(), "Publication not confirmed");
    for (const item of items) {
      if (done.has(item.name)) continue;
      verifyFile(item);
      if (!(await present(client, item, publisher))) {
        verifyFile(item);
        record("Attempting " + item.name);
        client.publish(item);
        // Retry public reads only. Never retry an ambiguous write.
        for (let attempt = 0; ; attempt++) {
          if (await present(client, item)) break;
          assert(attempt < 6, item.name + " not yet visible on npm");
          await delay(3000);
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
async function main() {
  const [mode, option, ...extra] = process.argv.slice(2);
  assert(mode === "check" || mode === "publish");
  const authorization = "--authorize=" + version;
  assert(
    !extra.length && (!option || (mode === "publish" && option === authorization)),
    "Unexpected release options",
  );
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
  const status = () => git("status", "--porcelain", "--untracked-files=all");
  const head = git("rev-parse", "HEAD");
  const unchanged = () =>
    assert(!status() && git("rev-parse", "HEAD") === head, "Checkout changed during verification");
  preflight(status(), npm("config", "get", "registry"), npm("config", "get", "@kibibox:registry"), () => {
    workspace();
    execFileSync("npm", ["run", "verify"], { stdio: "inherit" });
    unchanged();
  });
  const items = verifiedArchives();
  fs.writeFileSync(path.join(directory, "verified.json"), JSON.stringify(items, null, 2));
  const user = npm("whoami", "--registry=" + registry);
  assert(user, "Missing npm authentication");
  const query = (...args: string[]) => JSON.parse(npm(...args, "--registry=" + registry, "--json"));
  const member =
    user === "kibibox" || ["owner", "admin", "developer"].includes(query("org", "ls", "kibibox", user)[user]);
  const publisher = {
    user,
    member,
    rights: query("access", "list", "packages", user),
    owned: query("access", "list", "packages", "@kibibox"),
  };
  const confirm = async () => {
    if (option === authorization && !process.stdin.isTTY) return true;
    assert(process.stdin.isTTY && process.stdout.isTTY, "Non-interactive release requires " + authorization);
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    try {
      return (await prompt.question("Type publish " + version + " to confirm: ")) === "publish " + version;
    } finally {
      prompt.close();
    }
  };
  const log = path.join(directory, "release-" + Date.now() + ".log");
  const record = (line: string) => {
    console.log(line);
    fs.appendFileSync(log, line + "\n", { mode: 0o600 });
  };
  record("Commit " + head);
  await release(
    items,
    publisher,
    {
      ...npmRegistry,
      publish(item) {
        unchanged();
        assert.equal(npm("whoami", "--registry=" + registry), user, "Publisher changed");
        verifyFile(item);
        npmRegistry.publish(item);
      },
    },
    mode === "publish" ? confirm : undefined,
    record,
  );
  console.log(mode === "check" ? "READY TO RELEASE" : "All four public archives verified");
}
if (import.meta.main)
  main().catch((error: unknown) => {
    console.error("RELEASE BLOCKED", error instanceof Error ? error.message : "Unknown error");
    process.exitCode = 1;
  });
