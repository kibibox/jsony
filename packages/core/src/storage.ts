// FILE: packages/core/src/storage.ts
import type { BinaryCodec } from "./binary.ts";
import { compactCodec, type CompactOptions } from "./compact.ts";
import type { JSONYNode } from "./contracts/types.ts";
import { isRecord } from "./contracts/validate.ts";
import { snapshotPlugins } from "./impl-v1/facade.ts";
import { transport } from "./transport.ts";
export const _FILE_ = { path: "repo:///packages/core/src/storage.ts", reviewLevel: 0 } as const;

const semantic = "jsony:external:1";
const arrays = {
  Int8Array,
  Uint8Array,
  Uint8ClampedArray,
  Int16Array,
  Uint16Array,
  Int32Array,
  Uint32Array,
  Float32Array,
  Float64Array,
  BigInt64Array,
  BigUint64Array,
};
type Kind = keyof typeof arrays | "ArrayBuffer" | "DataView" | "Buffer";
export type BinaryValue = ArrayBuffer | ArrayBufferView;
export interface BinaryReference {
  readonly id: string;
  readonly byteLength: number;
  readonly kind: Kind;
  readonly group?: number;
}
export interface BinaryHandle extends BinaryReference {
  load(): Promise<BinaryValue>;
}
export interface BinaryProvider {
  put(bytes: Uint8Array, signal?: AbortSignal): Promise<string>;
  get(id: string, signal?: AbortSignal): Promise<Uint8Array>;
}
export type Retrieval = "eager" | "reference" | "lazy";
export interface StorageOptions {
  provider?: BinaryProvider;
  policy?: "embed" | "threshold" | "external";
  threshold?: number;
  concurrency?: number;
  maxObjects?: number;
  maxBytes?: number;
  signal?: AbortSignal;
  compact?: CompactOptions;
}
export type StorageCode =
  | "INVALID_OPTIONS"
  | "INVALID_REFERENCE"
  | "LIMIT"
  | "ASYNC_REQUIRED"
  | "PROVIDER_REQUIRED"
  | "UPLOAD"
  | "DOWNLOAD"
  | "MISSING"
  | "LENGTH"
  | "INTEGRITY"
  | "ABORTED"
  | "TRANSPORT";
export class StorageError extends Error {
  constructor(
    readonly code: StorageCode,
    readonly written: readonly string[] = [],
  ) {
    super(code === "ASYNC_REQUIRED" ? "Use stringifyAsync or parseAsync for external binary data" : code);
    this.name = "StorageError";
  }
}
function fail(code: StorageCode): never {
  throw new StorageError(code);
}
function identifier(id: unknown): string {
  if (typeof id !== "string" || !id.length || id.length > 1024) fail("INVALID_REFERENCE");
  for (const ch of id) if (ch.charCodeAt(0) < 32) fail("INVALID_REFERENCE");
  return id;
}
type BufferHost = { prototype: object; from(buffer: ArrayBuffer): Uint8Array };
function host() {
  return (globalThis as unknown as { Buffer?: BufferHost }).Buffer;
}
function describe(x: object): { kind: Kind; bytes: Uint8Array } | undefined {
  if (Object.getPrototypeOf(x) === ArrayBuffer.prototype) {
    if (Reflect.ownKeys(x).length || Reflect.get(x, "resizable") === true) fail("INVALID_REFERENCE");
    return { kind: "ArrayBuffer" as const, bytes: new Uint8Array(x as ArrayBuffer) };
  }
  if (!ArrayBuffer.isView(x)) return;
  const proto = Object.getPrototypeOf(x);
  const kind =
    proto === DataView.prototype
      ? "DataView"
      : proto === host()?.prototype
        ? "Buffer"
        : (Object.keys(arrays) as (keyof typeof arrays)[]).find((k) => arrays[k].prototype === proto);
  if (!kind) return;
  const access = kind === "DataView" ? DataView.prototype : Object.getPrototypeOf(Uint8Array.prototype);
  const backing = Reflect.get(access, "buffer", x);
  if (!(backing instanceof ArrayBuffer)) return;
  return {
    kind,
    bytes: new Uint8Array(
      backing,
      Reflect.get(access, "byteOffset", x),
      Reflect.get(access, "byteLength", x),
    ),
  };
}
function materialize(kind: Kind, buffer: ArrayBuffer): BinaryValue {
  if (kind === "ArrayBuffer") return buffer;
  if (kind === "DataView") return new DataView(buffer);
  if (kind === "Buffer") return host()?.from(buffer) ?? fail("INVALID_REFERENCE");
  return new arrays[kind](buffer);
}
function reference(node: JSONYNode): BinaryReference {
  const r = node.$m.binary;
  if (
    Object.keys(node).length !== 1 ||
    Object.keys(node.$m).some((k) => !["type", "plugin", "id", "binary"].includes(k)) ||
    !isRecord(r) ||
    Object.keys(r).length !== (Object.hasOwn(r, "group") ? 4 : 3) ||
    !Object.hasOwn(r, "id") ||
    !Object.hasOwn(r, "kind") ||
    !Object.hasOwn(r, "byteLength")
  )
    fail("INVALID_REFERENCE");
  const { kind, byteLength } = r;
  if (
    typeof kind !== "string" ||
    typeof byteLength !== "number" ||
    !Number.isSafeInteger(byteLength) ||
    byteLength < 0 ||
    (!["ArrayBuffer", "Buffer", "DataView"].includes(kind) &&
      (!Object.hasOwn(arrays, kind) ||
        byteLength % arrays[kind as keyof typeof arrays].BYTES_PER_ELEMENT !== 0))
  )
    fail("INVALID_REFERENCE");
  const group = Object.hasOwn(r, "group") ? r.group : undefined;
  if (group !== undefined && (typeof group !== "number" || !Number.isSafeInteger(group) || group < 1))
    fail("INVALID_REFERENCE");
  return Object.freeze({
    id: identifier(r.id),
    kind: kind as Kind,
    byteLength,
    ...(group === undefined ? {} : { group }),
  });
}
export function storage(options: StorageOptions = {}) {
  const {
    provider,
    policy = provider ? "threshold" : "embed",
    threshold = 8192,
    concurrency = 4,
    maxObjects = 1024,
    maxBytes = 268435456,
    signal,
    compact = {},
  } = options;
  if (
    !["embed", "threshold", "external"].includes(policy) ||
    ![threshold, maxObjects, maxBytes, concurrency].every((n) => Number.isSafeInteger(n) && n >= 0) ||
    concurrency < 1 ||
    concurrency > 256
  )
    fail("INVALID_OPTIONS");
  const notation = {
    ...compact,
    ...(compact.keys ? { keys: { ...compact.keys } } : {}),
    ...(compact.plugins ? { plugins: snapshotPlugins(compact.plugins) } : {}),
  };
  if (notation.plugins?.some((p) => p.semantic === semantic)) fail("INVALID_OPTIONS");
  compactCodec(notation);
  function check() {
    if (signal?.aborted) fail("ABORTED");
  }
  function operation(asyncMode: boolean, mode: Retrieval, codec?: BinaryCodec) {
    check();
    if (!["eager", "reference", "lazy"].includes(mode)) fail("INVALID_OPTIONS");
    let count = 0,
      total = 0;
    function reserve(n: number) {
      total += n;
      if (++count > maxObjects || total > maxBytes) fail("LIMIT");
    }
    const sharedWrites = new Map<ArrayBufferLike, { id: string; group?: number }[]>();
    const sharedReads = new Map<
      number,
      { id: string; size: number; target?: ArrayBuffer; task?: Promise<ArrayBuffer> }
    >();
    const jobs: (() => Promise<void>)[] = [];
    const written: string[] = [];
    const pending = new Map<string, Promise<Uint8Array>>();
    const incoming = new Map<string, Uint8Array[]>();
    let active = 0;
    const waiting: (() => void)[] = [];
    async function get(id: string) {
      if (!provider) fail("PROVIDER_REQUIRED");
      if (active >= concurrency) await new Promise<void>((resolve) => waiting.push(resolve));
      else active++;
      try {
        check();
        const bytes = await provider.get(id, signal);
        check();
        if (!(bytes instanceof Uint8Array)) fail("DOWNLOAD");
        return bytes;
      } catch (e) {
        check();
        throw e instanceof StorageError ? e : new StorageError("DOWNLOAD");
      } finally {
        const next = waiting.shift();
        if (next) next();
        else active--;
      }
    }
    function load(r: BinaryReference) {
      let task = pending.get(r.id);
      if (!task) {
        task = get(r.id).finally(() => pending.delete(r.id));
        pending.set(r.id, task);
      }
      return task.then((bytes) => {
        if (bytes.byteLength !== r.byteLength) fail("LENGTH");
        return new Uint8Array(bytes).buffer;
      });
    }
    function resolve(node: JSONYNode) {
      const r = reference(node);
      reserve(r.byteLength);
      let backing: { id: string; size: number; target?: ArrayBuffer; task?: Promise<ArrayBuffer> } = {
        id: r.id,
        size: r.byteLength,
      };
      if (r.group !== undefined) {
        backing = sharedReads.get(r.group) ?? backing;
        if (backing.id !== r.id || backing.size !== r.byteLength) fail("INVALID_REFERENCE");
        sharedReads.set(r.group, backing);
      }
      if (mode === "reference") return r;
      if (!asyncMode) fail("ASYNC_REQUIRED");
      if (mode === "lazy") {
        let cached: Promise<BinaryValue> | undefined;
        return Object.freeze({
          ...r,
          load() {
            if (cached) return cached;
            backing.task ??= load(r).catch((e) => {
              delete backing.task;
              throw e;
            });
            cached = backing.task
              .then((b) => materialize(r.kind, b))
              .catch((e) => {
                cached = undefined;
                throw e;
              });
            return cached;
          },
        });
      }
      if (!provider) fail("PROVIDER_REQUIRED");
      if (backing.target) return materialize(r.kind, backing.target);
      const target = new Uint8Array(r.byteLength);
      backing.target = target.buffer;
      let group = incoming.get(r.id);
      if (!group) {
        const targets: Uint8Array[] = [];
        group = targets;
        incoming.set(r.id, targets);
        jobs.push(async () => {
          const bytes = await get(r.id);
          for (const out of targets) {
            if (bytes.byteLength !== out.byteLength) fail("LENGTH");
            out.set(bytes);
          }
        });
      }
      group.push(target);
      return materialize(r.kind, target.buffer);
    }
    function capture(x: object) {
      if (policy === "embed") return;
      const data = describe(x);
      if (!data || (policy === "threshold" && data.bytes.byteLength <= threshold)) return;
      if (!asyncMode) fail("ASYNC_REQUIRED");
      if (!provider) fail("PROVIDER_REQUIRED");
      reserve(data.bytes.byteLength);
      const binary: { kind: Kind; byteLength: number; id: string; group?: number } = {
        kind: data.kind,
        byteLength: data.bytes.byteLength,
        id: "",
      };
      const aliases = [binary];
      // Only full views can share backing without disclosing unrelated bytes.
      if (data.bytes.byteLength === data.bytes.buffer.byteLength) {
        const earlier = sharedWrites.get(data.bytes.buffer);
        if (earlier) {
          const first = earlier[0];
          if (!first) fail("INVALID_REFERENCE");
          first.group ??= count;
          binary.group = first.group;
          earlier.push(binary);
          return { type: "object", plugin: semantic, binary };
        }
        sharedWrites.set(data.bytes.buffer, aliases);
      }
      const snapshot = new Uint8Array(data.bytes);
      jobs.push(async () => {
        try {
          const id = identifier(await provider.put(snapshot, signal));
          for (const alias of aliases) alias.id = id;
          written.push(id);
        } catch (e) {
          check();
          throw e instanceof StorageError ? e : new StorageError("UPLOAD");
        }
      });
      return { type: "object", plugin: semantic, binary };
    }
    const bridge = codec?.[transport];
    if (codec && !bridge) fail("INVALID_OPTIONS");
    if (bridge?.options.plugins?.some((p) => p.semantic === semantic)) fail("INVALID_OPTIONS");
    let restore: (() => unknown) | undefined;
    const j = compactCodec(bridge?.options ?? notation, {
      capture,
      semantic,
      resolve,
      ...(asyncMode && mode === "eager"
        ? {
            defer: (f: () => unknown) => {
              restore = f;
            },
          }
        : {}),
    });
    const restored = (value: unknown) => (restore ? restore() : value);
    async function finish<T>(result: () => T) {
      let failure: StorageError | undefined;
      let index = 0;
      async function worker() {
        while (!failure && index < jobs.length) {
          const job = jobs[index++];
          try {
            check();
            await job?.();
            check();
          } catch (e) {
            failure ??= e instanceof StorageError ? e : new StorageError("TRANSPORT");
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(jobs.length, concurrency) }, worker));
      try {
        if (failure) throw failure;
        check();
        return result();
      } catch (e) {
        if (!written.length) throw e;
        throw new StorageError(e instanceof StorageError ? e.code : "TRANSPORT", Object.freeze(written));
      }
    }
    return { j, finish, restored };
  }
  return Object.freeze({
    stringify(value: unknown) {
      return operation(false, "eager").j.stringify(value);
    },
    parse(text: string, mode: "eager" | "reference" = "eager") {
      return operation(false, mode).j.parse(text);
    },
    async stringifyAsync(value: unknown) {
      const { j, finish } = operation(true, "eager");
      const doc = j.encode(value);
      return finish(() => JSON.stringify(doc));
    },
    async parseAsync(text: string, mode: Retrieval = "eager"): Promise<unknown> {
      const { j, finish, restored } = operation(true, mode);
      const out = j.parse(text);
      return finish(() => restored(out));
    },
    async encodeAsync(value: unknown, codec: BinaryCodec) {
      const { j, finish } = operation(true, "eager", codec);
      const doc = j.encode(value);
      return finish(() => (codec[transport] ?? fail("INVALID_OPTIONS")).write(doc));
    },
    async decodeAsync(bytes: Uint8Array, codec: BinaryCodec, mode: Retrieval = "eager"): Promise<unknown> {
      const { j, finish, restored } = operation(true, mode, codec);
      const out = j.decode((codec[transport] ?? fail("INVALID_OPTIONS")).read(bytes));
      return finish(() => restored(out));
    },
    async encodeDocumentAsync(value: unknown) {
      const { j, finish } = operation(true, "eager");
      const doc = j.annotate(j.encode(value));
      return finish(() => doc);
    },
    async decodeDocumentAsync(doc: JSONYNode, mode: Retrieval = "eager"): Promise<unknown> {
      const { j, finish, restored } = operation(true, mode);
      const out = j.decode(j.compact(doc));
      return finish(() => restored(out));
    },
  });
}
