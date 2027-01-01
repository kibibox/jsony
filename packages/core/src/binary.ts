// FILE: packages/core/src/binary.ts
import { transport } from "./transport.ts";
import { snapshotPlugins } from "./impl-v1/facade.ts";
import { compactFacade, type CompactOptions } from "./compact.ts";
import { isRecord } from "./contracts/validate.ts";
import type { JSONYNode } from "./contracts/types.ts";
import {
  dictionaries,
  DictionaryError,
  type DictionaryRegistry,
  type PropertyDictionary,
} from "./dictionary.ts";
export const _FILE_ = { path: "repo:///packages/core/src/binary.ts", reviewLevel: 0 } as const;
export interface BinaryOptions extends CompactOptions {
  dictionary?: PropertyDictionary;
  registry?: DictionaryRegistry;
  external?: string;
  limits?: {
    bytes?: number;
    depth?: number;
    nodes?: number;
    collection?: number;
    keyLength?: number;
    references?: number;
    binary?: number;
  };
}
export interface BinaryCodec {
  readonly [transport]?: {
    readonly options: CompactOptions;
    write(doc: unknown): Uint8Array;
    read(bytes: Uint8Array): unknown;
  };
  readonly id: "cbor" | "msgpack" | "bson";
  readonly version: 1;
  readonly capabilities: Readonly<{
    integerKeys: boolean;
    nativeBytes: true;
    nativeBigInt: boolean;
    browser: true;
    sharedReferences: "metadata";
    root: "any";
  }>;
  encode(value: unknown): Uint8Array;
  decode(bytes: Uint8Array): unknown;
  encodeDocument(doc: JSONYNode): Uint8Array;
  decodeDocument(bytes: Uint8Array): JSONYNode;
}
export interface PhysicalFormat {
  id: BinaryCodec["id"];
  pack(value: unknown): Uint8Array;
  unpack(bytes: Uint8Array): unknown;
  bytes?(x: unknown): unknown;
  integer?(n: bigint): unknown;
}
function invalid(reason: string): never {
  throw new TypeError(`JSONY binary: ${reason}`);
}
function fingerprint(bytes: unknown) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== 32) invalid("invalid fingerprint");
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
function field(x: unknown, k: string): unknown {
  return x instanceof Map ? x.get(k) : isRecord(x) && Object.hasOwn(x, k) ? x[k] : undefined;
}
function validText(s: string) {
  if (/[\uD800-\uDFFF]/u.test(s)) invalid("invalid Unicode");
}
export function binary(format: PhysicalFormat, options: BinaryOptions = {}): BinaryCodec {
  const { dictionary: dict, registry, external, limits, ...compact } = options;
  const j = compactFacade.create(compact);
  const bson = format.id === "bson",
    cbor = format.id === "cbor";
  const version = cbor ? 1 : bson ? 3 : 2;
  const notation = compact.keys
    ? [compact.keys.meta, compact.keys.value, compact.keys.array].join(",")
    : (compact.prefix ?? "$");
  const m = compact.keys?.meta ?? `${notation}m`,
    a = compact.keys?.array ?? `${notation}a`,
    v = compact.keys?.value ?? `${notation}v`;
  const custom = notation !== "$";
  const local = dict ? dictionaries([dict]) : undefined;
  const identity = dict
    ? Uint8Array.from(dict.fingerprint.match(/../g) ?? [], (h) => Number.parseInt(h, 16))
    : null;
  if (external !== undefined && (!dict || dict.fingerprint !== external))
    throw new DictionaryError("JSONY_DICTIONARY_FINGERPRINT_MISMATCH", external);
  const cap = {
    bytes: 16777216,
    depth: 512,
    nodes: 2000000,
    collection: 1000000,
    keyLength: 65535,
    references: 500000,
    binary: 16777216,
  };
  for (const [key, n] of Object.entries(limits ?? {})) {
    if (!Object.hasOwn(cap, key) || !Number.isSafeInteger(n) || n < 1 || n > cap[key as keyof typeof cap])
      invalid("invalid limit");
    cap[key as keyof typeof cap] = n;
  }
  const bsonKeys = bson && dict ? dict.properties.map((_, i) => `~${i.toString(36)}`) : undefined;
  function project(input: unknown, writing: boolean, dictionary?: PropertyDictionary, native = false) {
    let enriched = false;
    let nodes = 0,
      refs = 0;
    function visit(x: unknown, d: number, metadata = false): unknown {
      if (!writing && format.bytes) x = format.bytes(x);
      if (!writing && d >= 256) enriched = true;
      if (++nodes > cap.nodes || d > cap.depth) invalid("node or depth limit");
      if (typeof x === "string") {
        validText(x);
        return x;
      }
      if (typeof x === "boolean" || x === null) return x;
      if (typeof x === "number" && Number.isFinite(x) && !Object.is(x, -0)) return x;
      if (x instanceof Uint8Array) {
        if (writing || metadata || x.byteLength > cap.binary) invalid("binary limit or location");
        enriched = true;
        return j.encode(new Uint8Array(x));
      }
      if (
        !writing &&
        !metadata &&
        (typeof x === "number" || typeof x === "bigint" || x === undefined || x instanceof Date)
      ) {
        enriched = true;
        return j.encode(x);
      }
      if (Array.isArray(x)) {
        if (x.length > cap.collection) invalid("array limit");
        return x.map((y) => visit(y, d + 1, metadata));
      }
      if (!isRecord(x) && !(x instanceof Map)) invalid("unsupported physical value");
      const meta = metadata
        ? undefined
        : x instanceof Map
          ? x.get(m)
          : Object.hasOwn(x, m)
            ? x[m]
            : undefined;
      const plugin = meta && field(meta, "plugin");
      const type = meta && field(meta, "type");
      if (type === "reference" && ++refs > cap.references) invalid("reference limit");
      if (writing && cbor && meta) {
        if (type === "undefined") return undefined;
        if (type === "bigint") {
          if (!format.integer) invalid("missing integer codec");
          return format.integer(BigInt(field(x, v) as string));
        }
        if (field(meta, "jsNumber") && field(x, v) !== "-0" && Object.keys(meta as object).length === 2)
          return Number(field(x, v));
      }
      const backing =
        plugin === "jsony:js:ArrayBuffer:1" ||
        plugin === "jsony:js:SharedArrayBuffer:1" ||
        plugin === "jsony:js:Buffer:1";
      const asMap = writing && !bson && !!dictionary && !metadata;
      const reuse = writing && !dictionary && !metadata && !bson;
      const out = asMap
        ? new Map<string | number, unknown>()
        : reuse
          ? (x as Record<string, unknown>)
          : ({} as Record<string, unknown>);
      let count = 0;
      for (const raw of x instanceof Map ? x.keys() : Object.keys(x)) {
        const rawChild = x instanceof Map ? x.get(raw) : x[raw];
        const child = !writing && format.bytes ? format.bytes(rawChild) : rawChild;
        if (++count > cap.collection) invalid("map limit");
        let key = raw;
        if (!writing && bson && typeof key === "string" && key.startsWith("~")) {
          if (key.startsWith("~~")) key = key.slice(1);
          else if (key === "~!b") key = "_bsontype";
          else if (/^~(0|[1-9a-z][a-z0-9]*)$/.test(key)) key = Number.parseInt(key.slice(1), 36);
          else invalid("invalid BSON escape");
        }
        if (typeof key !== "string") {
          if (!dictionary || metadata || writing || typeof key !== "number")
            throw new DictionaryError("JSONY_DICTIONARY_INVALID_IDENTIFIER");
          key = dictionary.name(key);
          if (key === m || key === v || key === a) invalid("control identifier");
        }
        validText(key);
        if (key.length > cap.keyLength) invalid("property limit");
        if (bson && key.includes("\0")) invalid("BSON key contains NUL");
        const control = !metadata && (key === m || key === a || key === v);
        if (!writing && (control || (!compact.keys && key.startsWith(notation)))) enriched = true;
        const id =
          (writing || typeof raw === "string") && !metadata && !control ? dictionary?.id(key) : undefined;
        if (
          !writing &&
          typeof raw === "string" &&
          id !== undefined &&
          (!bson || !raw.startsWith("~") || raw.startsWith("~~") || raw === "~!b")
        )
          invalid("noncanonical dictionary key");
        let dest: string | number = key;
        if (writing) {
          if (id !== undefined) dest = bsonKeys ? (bsonKeys[id] as string) : id;
          else if (bson) dest = key.startsWith("~") ? `~${key}` : key === "_bsontype" ? "~!b" : key;
        }
        let value: unknown;
        if (
          backing &&
          key === "bytes" &&
          writing &&
          Array.isArray(child) &&
          child.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)
        ) {
          if (child.length > cap.binary) invalid("binary limit");
          value = Uint8Array.from(child);
        } else if (backing && key === "bytes" && !writing && child instanceof Uint8Array) {
          if (child.length > cap.binary) invalid("binary limit");
          value = Array.from(child);
        } else value = visit(child, d + 1, metadata || key === m);
        if (out instanceof Map) out.set(dest, value);
        else if (reuse) {
          if (value !== child) out[dest] = value;
        } else {
          if (Object.hasOwn(out, dest)) invalid("duplicate field");
          if (dest === "__proto__")
            Object.defineProperty(out, dest, { value, enumerable: true, writable: true, configurable: true });
          else out[dest] = value;
        }
      }
      return out;
    }
    const tree = visit(input, 0);
    return native && enriched ? j.decode(tree) : tree;
  }
  function check(bytes: Uint8Array) {
    if (!(bytes instanceof Uint8Array) || bytes.byteLength > cap.bytes || bytes.length === 0)
      invalid("input size");
  }
  function write(doc: unknown) {
    const body = project(doc, true, dict);
    const wrap = !!dict || custom || (bson && !isRecord(body));
    const result = format.pack(
      wrap ? { $J: [version, custom ? notation : null, external ? false : identity, body] } : body,
    );
    check(result);
    return result;
  }
  function read(bytes: Uint8Array, native = false) {
    check(bytes);
    let body = format.unpack(bytes);
    const header = field(body, "$J");
    let selected: PropertyDictionary | undefined;
    if (header !== undefined) {
      if (
        (body instanceof Map ? body.size : Object.keys(body as object).length) !== 1 ||
        !Array.isArray(header) ||
        header.length !== 4 ||
        header[0] !== version ||
        header[1] !== (custom ? notation : null)
      )
        invalid("wrong codec, version or notation");
      const token = format.bytes ? format.bytes(header[2]) : header[2];
      if (token === false) {
        if (!external || !dict) throw new DictionaryError("JSONY_DICTIONARY_NOT_FOUND");
        selected = dict;
      } else if (token !== null) {
        if (external) invalid("expected external identity");
        const fp = fingerprint(token);
        selected = fp === dict?.fingerprint ? dict : (registry ?? local ?? dictionaries([])).resolve(fp);
        if (selected.fingerprint !== fp)
          throw new DictionaryError("JSONY_DICTIONARY_FINGERPRINT_MISMATCH", fp);
      } else if (dict || external) invalid("expected dictionary");
      body = header[3];
    } else if (custom || dict || external) invalid("missing transport header");
    return project(body, false, selected, native);
  }
  return Object.freeze({
    [transport]: Object.freeze({
      options: Object.freeze({
        ...compact,
        ...(compact.keys ? { keys: Object.freeze({ ...compact.keys }) } : {}),
        ...(compact.plugins ? { plugins: snapshotPlugins(compact.plugins) } : {}),
      }),
      write,
      read: (bytes: Uint8Array) => read(bytes),
    }),
    id: format.id,
    version: 1 as const,
    capabilities: Object.freeze({
      integerKeys: !bson,
      nativeBytes: true as const,
      nativeBigInt: cbor,
      browser: true as const,
      sharedReferences: "metadata" as const,
      root: "any" as const,
    }),
    encode: (x: unknown) => write(j.encode(x)),
    decode: (b: Uint8Array) => read(b, true),
    encodeDocument: (doc: JSONYNode) => write(j.compact(doc)),
    decodeDocument: (b: Uint8Array) => j.annotate(read(b)),
  });
}
