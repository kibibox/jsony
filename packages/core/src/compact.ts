// FILE: packages/core/src/compact.ts
import type { JSONValue, JSONYNode, JSONYOptions, JSONYArray, JSONYPrimitive } from "./contracts/types.ts";
import { assertJSON, fail, indexExpanded, isRecord, keys, validateJSONY } from "./contracts/validate.ts";
import { snapshotPlugins } from "./impl-v1/facade.ts";
import { asyncGraph } from "./impl-v1/async.ts";
import { defaultSystemPlugins, defaultJSONYPlugins } from "./plugin/index.ts";
import { restoreDocument, restoringPlugin } from "./impl-v1/javascript.ts";
import { DatePlugin, dateMilliseconds, validMilliseconds } from "./plugin/Date.ts";
export interface CompactOptions extends JSONYOptions {
  readonly views?: "full" | "reject-partial";
  readonly prefix?: string;
  readonly keys?: { readonly meta: string; readonly array: string; readonly value: string };
}
type RecordValue = Record<string, JSONValue>;
const decimal = (x: unknown): x is string => typeof x === "string" && /^(0|-?[1-9][0-9]*)$/.test(x);

// The scan has already checked the dense array and finite numbers. Keep
// nonnumeric values on the normal path for nested metadata and references.
function numericPayload(values: unknown[]): boolean {
  for (let i = 0; i < values.length; i++) if (typeof values[i] !== "number") return false;
  return true;
}

// Exact leaf envelopes only. Extra metadata (including an anchor) needs the
// full document pass. The scan handles depth and reserved keys separately.
function simpleLeaf(node: Record<string, unknown>, meta: unknown): boolean {
  if (!isRecord(meta) || !Object.hasOwn(meta, "type") || Object.keys(node).length !== 2) return false;
  if (meta.type === "bigint")
    return Object.keys(meta).length === 1 && Object.hasOwn(node, "$v") && decimal(node.$v);
  return (
    meta.type === "object" &&
    Object.keys(meta).length === 2 &&
    Object.hasOwn(meta, "plugin") &&
    meta.plugin === DatePlugin.semantic &&
    Object.hasOwn(node, "milliseconds") &&
    validMilliseconds(node.milliseconds)
  );
}

// The entire tree was checked before modifying any fresh JSON.parse container.
function restoreLeaves(x: unknown): unknown {
  if (x === null || typeof x !== "object") return x;
  if (Array.isArray(x)) {
    for (let i = 0; i < x.length; i++) x[i] = restoreLeaves(x[i]);
  } else {
    const record = x as Record<string, unknown>;
    if (Object.hasOwn(record, "$m"))
      return Object.hasOwn(record, "$v")
        ? BigInt(record.$v as string)
        : new Date(record.milliseconds as number);
    for (const key of Object.keys(record)) record[key] = restoreLeaves(record[key]);
  }
  return x;
}
function put(target: Record<string, unknown>, key: string, value: unknown) {
  if (key === "__proto__")
    Object.defineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });
  else target[key] = value;
}
function create(options: CompactOptions = {}) {
  return compactCodec(options);
}
export function compactCodec(
  options: CompactOptions,
  attachment?: {
    capture(value: object): RecordValue | undefined;
    semantic: string;
    resolve(node: JSONYNode): object;
    defer?: (restore: () => unknown) => void;
  },
) {
  if (
    !isRecord(options as unknown) ||
    keys(options, "options").some((k) => !["prefix", "keys", "plugins", "views"].includes(k))
  )
    fail("$", "invalid options");
  const { keys: names, prefix, views = "reject-partial" } = options;
  if (views !== "full" && views !== "reject-partial") fail("$", "invalid view policy");
  if (
    names !== undefined &&
    (!isRecord(names as unknown) || prefix !== undefined || keys(names, "notation").length !== 3)
  )
    fail("$", "invalid notation");
  const p = prefix === undefined ? "$" : prefix;
  if (typeof p !== "string" || !/^[$@#_!%~:]{1,16}$/.test(p)) fail("$", "invalid prefix");
  const { meta: m, value: v, array: a } = names ?? { meta: `${p}m`, value: `${p}v`, array: `${p}a` };
  const fields = [m, v, a];
  if (
    new Set(fields).size !== 3 ||
    fields.some(
      (k) =>
        typeof k !== "string" ||
        !/^[$@#_!%~:A-Za-z][\w$@#!%~:-]{0,63}$/.test(k) ||
        ["__proto__", "prototype", "constructor"].includes(k),
    )
  )
    fail("$", "invalid keys");
  const reserved = (k: string) => (names ? fields.includes(k) : k.startsWith(p));
  const check = (k: string) => {
    if (reserved(k)) fail(k, "reserved property");
  };
  function checkView(x: unknown) {
    if (views !== "full" && ArrayBuffer.isView(x)) {
      const proto = x instanceof DataView ? DataView.prototype : Object.getPrototypeOf(Uint8Array.prototype);
      const size = Reflect.get(proto, "byteLength", x),
        buffer = Reflect.get(proto, "buffer", x);
      if (
        size !==
        Reflect.get(
          buffer instanceof ArrayBuffer ? ArrayBuffer.prototype : SharedArrayBuffer.prototype,
          "byteLength",
          buffer,
        )
      )
        fail("$", "partial view requires views full");
    }
  }
  const config: JSONYOptions =
    options.plugins !== undefined ? { plugins: snapshotPlugins(options.plugins) } : {};
  const plugins = config.plugins ?? defaultJSONYPlugins;
  if (config.plugins) {
    const owners = new Set<string>();
    for (const plugin of plugins)
      if (plugin.semantic) {
        if (owners.has(plugin.semantic)) fail("$", "duplicate plugin identity");
        owners.add(plugin.semantic);
      }
  }
  const bufferType = (name: unknown) =>
    name === "jsony:js:ArrayBuffer:1" || name === "jsony:js:SharedArrayBuffer:1";
  async function asyncEncode(value: unknown): Promise<JSONValue> {
    const materialize = (child: unknown, active: Set<unknown>): Promise<JSONYNode> =>
      asyncGraph(
        child,
        config.plugins ?? defaultSystemPlugins,
        materialize,
        JSON.stringify,
        active,
        undefined,
        checkView,
      );
    return compact(await materialize(value, new Set()));
  }
  function compact(document: JSONYNode): JSONValue {
    validateJSONY(document);
    function visit(node: JSONYNode): JSONValue {
      const meta = node.$m,
        plain = Object.keys(meta).length === 1;
      if (meta.type === "array") {
        const items = (node as JSONYArray).$a.map(visit);
        return plain ? items : { [m]: meta, [a]: items };
      }
      if (meta.type === "object") {
        const result: RecordValue = plain ? {} : { [m]: meta };
        for (const [key, child] of Object.entries(node))
          if (key !== "$m") {
            check(key);
            put(result, key, visit(child as JSONYNode));
          }
        return result;
      }
      const payload = (node as JSONYPrimitive).$v;
      return plain && meta.type !== "reference" ? payload : { [m]: meta, [v]: payload };
    }
    return visit(document);
  }
  function encode(input: unknown): JSONValue {
    const seen = new Map<
      object,
      { output: RecordValue; array?: { items: JSONValue[]; parent: RecordValue; key: string }; id?: string }
    >();
    let next = 0;
    function write(x: unknown, parent: RecordValue, key: string, depth: number): void {
      if (depth >= 256) fail("$", "depth limit");
      if (
        x === null ||
        typeof x === "boolean" ||
        typeof x === "string" ||
        (typeof x === "number" && Number.isFinite(x) && !Object.is(x, -0))
      ) {
        put(parent, key, x);
        return;
      }
      if (typeof x === "number") {
        put(parent, key, {
          [m]: { type: "string", jsNumber: true },
          [v]: Object.is(x, -0) ? "-0" : String(x),
        });
        return;
      }
      if (typeof x === "bigint" || x === undefined) {
        put(parent, key, { [m]: { type: typeof x }, [v]: x === undefined ? null : String(x) });
        return;
      }
      if (typeof x !== "object") fail("$", "unsupported value");
      const prior = seen.get(x);
      if (prior) {
        if (!prior.id) {
          prior.id = `n${++next}`;
          if (prior.array)
            put(prior.array.parent, prior.array.key, {
              [m]: { type: "array", id: prior.id },
              [a]: prior.array.items,
            });
          else prior.output[m] = { type: "object", ...(prior.output[m] as RecordValue), id: prior.id };
        }
        put(parent, key, { [m]: { type: "reference", local: true }, [v]: prior.id });
        return;
      }
      const array = Array.isArray(x),
        output: RecordValue = {};
      const items: JSONValue[] | undefined = array ? [] : undefined;
      seen.set(x, items ? { output, array: { items, parent, key } } : { output });
      put(parent, key, items ?? output);
      if (items) {
        for (const k of keys(x, "$"))
          write((x as Record<string, unknown>)[k], items as unknown as RecordValue, k, depth + 1);
        return;
      }
      if (isRecord(x)) {
        // Consume the checked data descriptor directly. Never read through a getter.
        for (const k of Reflect.ownKeys(x)) {
          if (typeof k !== "string") fail("$", "symbol keys are not JSON");
          check(k);
          const entry = Object.getOwnPropertyDescriptor(x, k);
          if (!entry?.enumerable || !("value" in entry)) fail("$", "expected enumerable data properties");
          write(entry.value, output, k, depth + 1);
        }
        return;
      }
      const external = attachment?.capture(x);
      if (external) {
        output[m] = external;
        return;
      }
      checkView(x);
      const matches = config.plugins ? plugins.filter((t) => t.accepts(x)) : undefined;
      const plugin = matches ? matches[0] : defaultJSONYPlugins.find((t) => t.accepts(x));
      if (
        !plugin ||
        (matches && matches.length !== 1) ||
        "kind" in plugin ||
        !plugin.semantic ||
        !plugin.create
      )
        fail("$", "expected one synchronous semantic plugin");
      if (!config.plugins && plugin === DatePlugin) {
        const milliseconds = dateMilliseconds(x);
        output[m] = { type: "object", plugin: plugin.semantic };
        check("milliseconds");
        write(milliseconds, output, "milliseconds", depth + 1);
        return;
      }
      // Standard plugins emit named fields through the graph context. Defer
      // traversal until their final parent is available for array backpatching.
      const children = new Map<JSONYNode, unknown>();
      const node = plugin.toJSONY(x, {
        encode(child) {
          const slot: JSONYNode = { $m: { type: "null" }, $v: null };
          children.set(slot, child);
          return slot;
        },
      });
      if (config.plugins) {
        keys(node, "$");
        assertJSON(node.$m, "$", false);
        if (node.$m.type !== "object" || node.$m.plugin !== plugin.semantic || Object.hasOwn(node.$m, "id"))
          fail("$", "invalid plugin envelope");
        validateJSONY(node);
      }
      output[m] = node.$m;
      for (const [k, slot] of Object.entries(node))
        if (k !== "$m") {
          check(k);
          if (!children.has(slot as JSONYNode)) fail("$", "invalid standard plugin field");
          const child = children.get(slot as JSONYNode);
          if (!config.plugins && k === "bytes" && bufferType(plugin.semantic)) put(output, k, child);
          else write(child, output, k, depth + 1);
        }
    }
    const root: RecordValue = {};
    write(input, root, "root", 0);
    return root.root as JSONValue;
  }
  function expand(
    input: unknown,
    scalars?: Map<JSONYNode, unknown>,
    aliases?: Map<JSONYNode, Map<string, string>>,
  ): JSONYNode {
    function visit(x: unknown, d: number): JSONYNode {
      if (d >= 256) fail("$", "depth limit");
      if (Array.isArray(x)) return { $m: { type: "array" }, $a: x.map((y) => visit(y, d + 1)) };
      if (!isRecord(x)) return { $m: { type: x === null ? "null" : typeof x }, $v: x } as JSONYNode;
      const has = Object.hasOwn(x, m),
        meta = has ? x[m] : { type: "object" };
      if (!isRecord(meta) || !Object.hasOwn(meta, "type")) fail("$", "invalid metadata");
      if (meta.type === "object") {
        // The scan already checked every value and detached input containers.
        // A flat record without controls cannot carry anchors or references.
        const fields = Object.keys(x);
        if (
          !has &&
          scalars &&
          !config.plugins &&
          d < 255 &&
          fields.every((k) => !reserved(k) && (x[k] === null || typeof x[k] !== "object"))
        ) {
          const slot: JSONYNode = { $m: { type: "null" }, $v: null };
          scalars.set(slot, x);
          return slot;
        }
        const node = { $m: meta } as unknown as JSONYNode;
        for (const k of fields)
          if (k !== m) {
            check(k);
            let field = k;
            if (k.startsWith("$") || k.startsWith("~")) {
              if (!aliases && k.startsWith("$")) fail(k, "reserved annotated key");
              if (aliases) {
                field = `~${k}`;
                let map = aliases.get(node);
                if (!map) {
                  map = new Map();
                  aliases.set(node, map);
                }
                map.set(field, k);
              }
            }
            const child = x[k];
            if (
              !config.plugins &&
              scalars &&
              field === "bytes" &&
              bufferType(meta.plugin) &&
              Array.isArray(child) &&
              numericPayload(child)
            ) {
              // Standard backing plugins check the numeric range before allocation.
              const slot: JSONYNode = { $m: { type: "null" }, $v: null };
              scalars.set(slot, child);
              put(node as Record<string, unknown>, field, slot);
            } else put(node as Record<string, unknown>, field, visit(child, d + 1));
          }
        if (attachment && scalars && meta.plugin === attachment.semantic)
          scalars.set(node, attachment.resolve(node));
        return node;
      }
      const field = meta.type === "array" ? a : v;
      if (Object.keys(x).length !== 2 || !Object.hasOwn(x, field)) fail("$", "unexpected wrapper fields");
      const payload = x[field];
      if (meta.type === "array") {
        if (!Array.isArray(payload)) fail("$", "expected array");
        return { $m: meta, $a: payload.map((y) => visit(y, d + 1)) } as unknown as JSONYNode;
      }
      if (meta.type === "undefined" || meta.type === "bigint") {
        if (
          !scalars ||
          Object.keys(meta).length !== 1 ||
          (meta.type === "undefined" ? payload !== null : !decimal(payload))
        )
          fail("$", "invalid compact scalar");
        const node: JSONYNode = { $m: { type: "null" }, $v: null };
        scalars.set(node, payload === null ? undefined : BigInt(payload as string));
        return node;
      }
      return { $m: meta, $v: payload } as JSONYNode;
    }
    return visit(input, 0);
  }
  function annotate(input: unknown): JSONYNode {
    assertJSON(input, "$", false);
    const result = expand(input);
    validateJSONY(result);
    return result;
  }
  function read(input: unknown, parsed: boolean): unknown {
    let enriched = false;
    let leaves = parsed && !config.plugins && !attachment && !names && p === "$" && !restoringPlugin();
    const visited = parsed ? undefined : new Set<object>();
    function scan(x: unknown, d: number): unknown {
      if (d >= 512) fail("$", "depth limit");
      if (d >= 256) {
        enriched = true;
        leaves = false;
      }
      if (x === null || typeof x === "string" || typeof x === "boolean") return x;
      if (typeof x === "number" && Number.isFinite(x)) return x;
      if (typeof x !== "object") fail("$", "invalid JSON");
      if (visited?.has(x)) fail("$", "repeated document container; use local references");
      visited?.add(x);
      if (parsed && Array.isArray(x)) {
        for (let i = 0; i < x.length; i++) {
          const item: unknown = x[i];
          if (d < 255 && typeof item === "number" && Number.isFinite(item)) continue;
          scan(item, d + 1);
        }
        return x;
      }
      const out: Record<string, unknown> = parsed
        ? (x as Record<string, unknown>)
        : Array.isArray(x)
          ? ([] as unknown as Record<string, unknown>)
          : {};
      for (const k of parsed ? Object.keys(x) : keys(x, "$")) {
        if (k === m) {
          enriched = true;
          const record = x as Record<string, unknown>;
          if (leaves && simpleLeaf(record, record[k])) continue;
          leaves = false;
          const metadata = record[k];
          // Parsed objects already have enumerable own data fields. For flat
          // string/boolean metadata the values themselves prove JSON safety.
          if (
            !parsed ||
            !isRecord(metadata) ||
            !Object.keys(metadata).every(
              (key) => typeof metadata[key] === "string" || typeof metadata[key] === "boolean",
            )
          )
            assertJSON(metadata, "$", false);
          if (!parsed) put(out, k, (x as Record<string, unknown>)[k]);
          continue;
        }
        const child = scan((x as Record<string, unknown>)[k], d + 1);
        if (!parsed) put(out, k, child);
        if (reserved(k)) {
          enriched = true;
          if (k !== "$v" || !Object.hasOwn(x, "$m")) leaves = false;
        }
      }
      return parsed ? x : out;
    }
    const plain = scan(input, 0);
    if (!enriched) return plain;
    if (leaves) return restoreLeaves(plain);
    const scalars = new Map<JSONYNode, unknown>(),
      aliases = new Map<JSONYNode, Map<string, string>>();
    const root = expand(plain, scalars, aliases);
    if (attachment?.defer) {
      // Validate before I/O. Hydrate registered types only once the bytes are available.
      validateJSONY(root);
      attachment.defer(() => restoreDocument(root, config, scalars, aliases));
      return;
    }
    const index = parsed && !config.plugins && !attachment ? indexExpanded(root) : undefined;
    return restoreDocument(root, config, scalars, aliases, index);
  }
  return Object.freeze({
    encode,
    asyncEncode,
    decode: (input: unknown) => read(input, false),
    stringify: (x: unknown) => JSON.stringify(encode(x)),
    parse(text: string): unknown {
      if (typeof text !== "string") fail("$", "expected text");
      return read(JSON.parse(text), true);
    },
    compact,
    annotate,
  });
}
export const compactFacade = Object.freeze({ ...create(), create });
