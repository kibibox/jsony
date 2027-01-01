// FILE: scripts/storage-hook.ts
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
const file = process.env.JSONY_MUTANT;
if (!file) throw Error("Missing storage mutation");
const source = readFileSync(file, "utf8");
registerHooks({
  load(url, context, next) {
    const result = next(url, context);
    return url.endsWith("/dist/storage.js") ? { ...result, source } : result;
  },
});
