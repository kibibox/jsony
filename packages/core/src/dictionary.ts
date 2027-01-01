// FILE: packages/core/src/dictionary.ts
import { isRecord, keys } from "./contracts/validate.ts";
export const _FILE_ = { path: "repo:///packages/core/src/dictionary.ts", reviewLevel: 0 } as const;
export type DictionaryErrorCode =
  | "JSONY_DICTIONARY_NOT_FOUND"
  | "JSONY_DICTIONARY_FINGERPRINT_MISMATCH"
  | "JSONY_DICTIONARY_VERSION_UNSUPPORTED"
  | "JSONY_DICTIONARY_INVALID_IDENTIFIER"
  | "JSONY_DICTIONARY_INVALID_MANIFEST";
export class DictionaryError extends TypeError {
  constructor(
    readonly code: DictionaryErrorCode,
    readonly fingerprint?: string,
  ) {
    super(code);
    this.name = "DictionaryError";
  }
}
export interface DictionaryManifest {
  readonly format: 1;
  readonly revision: number;
  readonly properties: readonly string[];
  readonly fingerprint: string;
}
export interface PropertyDictionary extends DictionaryManifest {
  readonly size: number;
  readonly nameBytes: number;
  id(name: string): number | undefined;
  name(id: number): string;
  manifest(): DictionaryManifest;
  successor(properties: readonly string[], revision?: number): Promise<PropertyDictionary>;
}
const utf8 = new TextEncoder();
function invalid(): never {
  throw new DictionaryError("JSONY_DICTIONARY_INVALID_MANIFEST");
}
function checkName(s: string) {
  if (typeof s !== "string" || s.length > 65535 || /[\uD800-\uDFFF]/u.test(s)) invalid();
  const n = utf8.encode(s).length;
  if (n > 65535) invalid();
  return n;
}
const issued = new WeakSet<PropertyDictionary>();
export async function dictionary(properties: readonly string[], revision = 1): Promise<PropertyDictionary> {
  if (
    !Array.isArray(properties) ||
    properties.length > 65536 ||
    !Number.isSafeInteger(revision) ||
    revision < 1
  )
    invalid();
  keys(properties, "dictionary");
  const ids = new Map<string, number>();
  let nameBytes = 0;
  const names = Object.freeze(
    Array.from(properties, (s: string, i) => {
      nameBytes += checkName(s);
      if (ids.has(s) || nameBytes > 4194304) invalid();
      ids.set(s, i);
      return s;
    }),
  );
  const input = utf8.encode(JSON.stringify(["JSONY/property-dictionary", 1, revision, names]));
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", input));
  const fingerprint = Array.from(digest, (x) => x.toString(16).padStart(2, "0")).join("");
  const manifest: DictionaryManifest = Object.freeze({ format: 1, revision, properties: names, fingerprint });
  const result: PropertyDictionary = Object.freeze({
    ...manifest,
    size: names.length,
    nameBytes,
    id: (s: string) => ids.get(s),
    name: (i: number) => {
      if (!Number.isSafeInteger(i) || i < 0 || i >= names.length)
        throw new DictionaryError("JSONY_DICTIONARY_INVALID_IDENTIFIER", fingerprint);
      return names[i] as string;
    },
    manifest: () => manifest,
    successor: (more: readonly string[], next = revision + 1) => dictionary([...names, ...more], next),
  });
  issued.add(result);
  return result;
}
export async function importDictionary(value: unknown): Promise<PropertyDictionary> {
  if (!isRecord(value)) invalid();
  try {
    if (keys(value, "manifest").length !== 4) invalid();
  } catch {
    invalid();
  }
  if (value.format !== 1) throw new DictionaryError("JSONY_DICTIONARY_VERSION_UNSUPPORTED");
  if (
    !Array.isArray(value.properties) ||
    typeof value.revision !== "number" ||
    typeof value.fingerprint !== "string" ||
    !/^[a-f0-9]{64}$/.test(value.fingerprint)
  )
    invalid();
  let d: PropertyDictionary;
  try {
    d = await dictionary(value.properties, value.revision);
  } catch {
    invalid();
  }
  if (d.fingerprint !== value.fingerprint)
    throw new DictionaryError("JSONY_DICTIONARY_FINGERPRINT_MISMATCH", value.fingerprint);
  return d;
}
export interface DictionaryRegistry {
  resolve(fingerprint: string): PropertyDictionary;
}
export function dictionaries(list: readonly PropertyDictionary[]): DictionaryRegistry {
  const map = new Map<string, PropertyDictionary>();
  for (const item of list) {
    if (!issued.has(item)) invalid();
    map.set(item.fingerprint, item);
  }
  return Object.freeze({
    resolve(fingerprint: string) {
      const found = map.get(fingerprint);
      if (!found) throw new DictionaryError("JSONY_DICTIONARY_NOT_FOUND", fingerprint);
      return found;
    },
  });
}
export type TrainingPolicy = "frequency" | "alphabetical" | "savings";
export interface TrainingOptions {
  limit?: number;
  policy?: TrainingPolicy;
  previous?: PropertyDictionary;
  revision?: number;
}
export function analyzeProperties(records: Iterable<unknown>) {
  const counts = new Map<string, number>();
  let occurrences = 0,
    totalBytes = 0;
  function visit(x: unknown, d: number, seen: Set<object>) {
    if (x === null || typeof x !== "object" || seen.has(x)) return;
    if (d >= 256) throw new RangeError("training depth");
    seen.add(x);
    if (x instanceof Map) {
      for (const [key, v] of x) {
        visit(key, d + 1, seen);
        visit(v, d + 1, seen);
      }
      return;
    }
    if (x instanceof Set) {
      for (const v of x) visit(v, d + 1, seen);
      return;
    }
    if (!isRecord(x) && !Array.isArray(x)) return;
    for (const k of keys(x, "training")) {
      if (!Array.isArray(x)) {
        counts.set(k, (counts.get(k) ?? 0) + 1);
        occurrences++;
      }
      visit((x as Record<string, unknown>)[k], d + 1, seen);
    }
  }
  for (const row of records) visit(row, 0, new Set());
  let uniqueBytes = 0;
  const entries = Array.from(counts, ([name, count]) => {
    const bytes = checkName(name);
    totalBytes += count * bytes;
    uniqueBytes += bytes;
    return { name, count, bytes, score: bytes * (count - 1) };
  });
  return { entries, occurrences, totalBytes, repeatedBytes: totalBytes - uniqueBytes };
}
export async function trainDictionary(records: Iterable<unknown>, options: TrainingOptions = {}) {
  const { limit = 65536, policy = "savings", previous } = options;
  if (
    !Number.isSafeInteger(limit) ||
    limit < 0 ||
    limit > 65536 ||
    (previous && (!issued.has(previous) || limit < previous.size)) ||
    !["frequency", "alphabetical", "savings"].includes(policy)
  )
    invalid();
  const stats = analyzeProperties(records);
  const rank = (e: (typeof stats.entries)[number]) =>
    policy === "frequency" ? e.count : policy === "savings" ? e.score : 0;
  const names = [...(previous?.properties ?? [])];
  for (const e of stats.entries.sort((a, b) => rank(b) - rank(a) || (a.name < b.name ? -1 : 1))) {
    if (names.length >= limit) break;
    if (e.count > 1 && e.bytes > 0 && previous?.id(e.name) === undefined) names.push(e.name);
  }
  const result = await dictionary(names, options.revision ?? (previous?.revision ?? 0) + 1);
  let hits = 0,
    identifierBytes = 0,
    estimatedSavings = 0;
  for (const e of stats.entries) {
    const id = result.id(e.name);
    if (id === undefined) continue;
    const cost = id < 24 ? 1 : id < 256 ? 2 : 3;
    hits += e.count;
    identifierBytes += cost * e.count;
    estimatedSavings += (e.bytes + (e.bytes < 24 ? 1 : e.bytes < 256 ? 2 : 3) - cost) * e.count;
  }
  return { dictionary: result, ...stats, hits, identifierBytes, estimatedSavings };
}
