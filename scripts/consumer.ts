// FILE: scripts/consumer.ts
import { verifyLicense, seedConsumerLock, version } from "./release.ts";
import { build } from "esbuild";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jsony-all-"));
const run = (cmd: string, ...args: string[]) =>
  execFileSync(cmd, args, {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, NODE_OPTIONS: "", NODE_PATH: "" },
  });
try {
  fs.writeFileSync(dir + "/package.json", '{"type":"module","private":true}');
  const files = ["", "-cbor", "-msgpack", "-bson"].map((suffix) =>
    path.resolve(".dev-artifacts/packages/kibibox-jsony" + suffix + "-" + version + ".tgz"),
  );
  seedConsumerLock(dir);
  run("npm", "install", "--ignore-scripts", "--offline", "--no-audit", "--no-fund", ...files);
  const lock = JSON.parse(fs.readFileSync(dir + "/package-lock.json", "utf8"));
  const names = Object.keys(lock.packages).filter((f) => f.includes("@kibibox/"));
  assert.equal(names.length, 4);
  for (const name of names) {
    verifyLicense(dir + "/" + name);
    assert(name.startsWith("node_modules/@kibibox/"));
    assert(!fs.lstatSync(dir + "/" + name).isSymbolicLink());
  }
  fs.mkdirSync(dir + "/scripts");
  await build({
    entryPoints: ["scripts/golden.test.ts", "scripts/storage.test.ts"],
    bundle: true,
    packages: "external",
    platform: "node",
    format: "esm",
    outdir: dir + "/scripts",
  });
  console.log(run(process.execPath, "--test", "scripts/golden.test.js", "scripts/storage.test.js"));
  fs.copyFileSync("scripts/consumer-contract.ts", dir + "/consumer.ts");
  for (const name of ["JSONY", "JSONYDocument"])
    run(
      process.execPath,
      "--input-type=module",
      "-e",
      `import { ${name} } from "@kibibox/jsony"; ${name}.parse("42");`,
    );
  run(
    path.resolve("node_modules/.bin/tsc"),
    "--ignoreConfig",
    "--strict",
    "--target",
    "es2022",
    "--module",
    "nodenext",
    "consumer.ts",
  );
  run(process.execPath, "consumer.js");
  const readme = fs.readFileSync(dir + "/node_modules/@kibibox/jsony/README.md", "utf8");
  for (const [, code] of readme.matchAll(/```ts\n([\s\S]*?)```/g)) {
    fs.writeFileSync(dir + "/readme.ts", code!);
    run(
      path.resolve("node_modules/.bin/tsc"),
      "--ignoreConfig",
      "--strict",
      "--target",
      "es2022",
      "--module",
      "nodenext",
      "readme.ts",
    );
    run(process.execPath, "readme.js");
  }
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
