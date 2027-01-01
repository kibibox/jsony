// FILE: scripts/storage-mutations.ts
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
const source = readFileSync("packages/core/dist/storage.js", "utf8");
const cases: [string, string, string, string][] = [
  ["threshold ignored", "data.bytes.byteLength <= threshold", "false", "threshold 1$"],
  [
    "threshold equality",
    "data.bytes.byteLength <= threshold",
    "data.bytes.byteLength < threshold",
    "threshold 8192",
  ],
  [
    "wrong range",
    "new Uint8Array(data.bytes)",
    "new Uint8Array(data.bytes.buffer,0,data.bytes.length)",
    "partial and pooled",
  ],
  ["corrupt download", "out.set(bytes);", "out.fill(0);", "threshold 8193"],
  [
    "swallow upload",
    'throw e instanceof StorageError ? e : new StorageError("UPLOAD");',
    "return;",
    "limits, cancellation",
  ],
  ["cancellation", "if (signal?.aborted)", "if(false)", "limits, cancellation"],
  ["reference download", 'if (mode === "reference")', "if(false)", "deduplication and explicit"],
  ["logging", "...r,", "...r,toJSON(){get(r.id);return r},", "deduplication and explicit"],
  [
    "merge buffers",
    "const target = new Uint8Array(r.byteLength);",
    "const target = incoming.get(r.id)?.[0]??new Uint8Array(r.byteLength);",
    "deduplication and explicit",
  ],
  ["duplicate retrieval", "let task = pending.get(r.id);", "let task;", "deduplication and explicit"],
  ["limit bypass", "function reserve(n) {", "function reserve(n) {return;", "limits, cancellation"],
  [
    "metadata confusion",
    "const out = j.parse(text);",
    "const out = j.parse(text);if(out?.plugin===semantic)await provider.get(out.binary.id);",
    "sync policy",
  ],
];
const dir = mkdtempSync(".dev-artifacts/mutations-");
try {
  for (const [name, from, to, pattern] of cases) {
    assert(source.includes(from), name);
    const file = dir + "/mutated.txt";
    writeFileSync(file, source.replace(from, to));
    const result = spawnSync(
      process.execPath,
      [
        "--import",
        "./scripts/storage-hook.ts",
        "--test",
        "--test-name-pattern",
        pattern,
        "scripts/storage.test.ts",
      ],
      { encoding: "utf8", env: { ...process.env, JSONY_MUTANT: file } },
    );
    const detected = result.status === 1 && /tests 1\b/.test(result.stdout) && /fail 1\b/.test(result.stdout);
    console.log(JSON.stringify({ name, detected, log: result.stdout, error: result.stderr }));
    if (!detected) process.exitCode = 1;
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
