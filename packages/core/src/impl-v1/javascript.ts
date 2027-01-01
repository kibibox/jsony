// FILE: packages/core/src/impl-v1/javascript.ts
import { normalizeJSONY } from "../contracts/json.ts";
import type {
  JSONYNode,
  JSONYArray,
  JSONYAware,
  JSONYInput,
  JSONYOptions,
  JSONYPrimitive,
  JSONYReference,
  JSONYSystemPlugin,
} from "../contracts/types.ts";
import {
  assertJSON,
  fail,
  isRecord,
  keys,
  validateJSONY,
  type indexExpanded,
} from "../contracts/validate.ts";

import { defaultJSONYPlugins, defaultSystemPlugins } from "../plugin/index.ts";

// Synchronous extension re-entry can cross js4y calls; retain only active invocations.
const activeExtensions = new Set<unknown>();
const activeRestorations = new Set<JSONYNode>();
/** @internal */
export function restoringPlugin(): boolean {
  return activeRestorations.size !== 0;
}
const standardBySemantic: Readonly<Record<string, JSONYSystemPlugin>> = Object.freeze(
  Object.fromEntries(defaultSystemPlugins.filter((p) => p.semantic).map((p) => [p.semantic, p])),
);

/** Built-in numbers/primitives, explicit JSONYAware, plain graphs, then conversion plugins. */
export function js4y(value: unknown, options: JSONYOptions = {}): JSONYNode {
  const plugins = options.plugins ?? defaultJSONYPlugins;
  const seen = new Map<object, string>();
  let nextId = 0;
  function convert(value: unknown, path: string, depth = 0): JSONYNode {
    if (depth >= 256) fail(path, "depth limit (256 nodes) exceeded");
    if (
      value === null ||
      typeof value === "string" ||
      typeof value === "boolean" ||
      (typeof value === "number" && Number.isFinite(value) && !Object.is(value, -0))
    ) {
      return { $m: { type: value === null ? "null" : typeof value }, $v: value } as JSONYNode;
    }
    if (typeof value === "number")
      return { $m: { type: "string", jsNumber: true }, $v: Object.is(value, -0) ? "-0" : String(value) };
    if (value !== null && typeof value === "object") {
      const previous = seen.get(value);
      if (previous) return { $m: { type: "reference", local: true }, $v: previous };
    }
    const container =
      value !== null && typeof value === "object" && (Array.isArray(value) || isRecord(value));
    const fields = container ? keys(value, path) : [];
    for (const key of fields) if (key.startsWith("$")) fail(`${path}.${key}`, "reserved $ property");
    let hook: unknown;
    if (value !== null && typeof value === "object") {
      for (let owner = value; owner; owner = Object.getPrototypeOf(owner)) {
        const descriptor = Object.getOwnPropertyDescriptor(owner, "toJSONY");
        if (!descriptor) continue;
        if (!("value" in descriptor)) fail(path, "toJSONY accessor is unsupported");
        hook = descriptor.value;
        break;
      }
    }
    const aware = typeof hook === "function";
    if (container && !aware) {
      const id = `n${++nextId}`;
      seen.set(value, id);
      if (Array.isArray(value))
        return {
          $m: { type: "array", id },
          $a: value.map((child, i) => convert(child, `${path}[${i}]`, depth + 1)),
        };
      return Object.fromEntries([
        ["$m", { type: "object", id }],
        ...fields.map((key) => [key, convert(value[key], `${path}.${key}`, depth + 1)]),
      ]) as JSONYNode;
    }
    let output: unknown;
    let contextual = false;
    let contextualId: string | undefined;
    let semantic: string | undefined;
    if (activeExtensions.has(value)) fail(path, "recursive extension conversion");
    if (activeExtensions.size >= 64) fail(path, "extension nesting limit (64) exceeded");
    activeExtensions.add(value);
    try {
      if (aware) {
        output = (hook as JSONYAware["toJSONY"]).call(value);
      } else {
        const matches = plugins.filter((plugin) => plugin.accepts(value));
        if (matches.length !== 1)
          fail(path, matches.length ? "ambiguous conversion plugins" : "unsupported JavaScript value");
        const plugin = matches[0];
        if (!plugin) fail(path, "unsupported JavaScript value");
        if ("kind" in plugin) fail(path, "async plugin requires asyncEnrich");
        semantic = plugin.semantic;
        contextual = semantic !== undefined;
        if (contextual) {
          if (!semantic || !plugin.create || value === null || typeof value !== "object")
            fail(path, "invalid semantic plugin");
          contextualId = `n${++nextId}`;
          seen.set(value as object, contextualId);
        }
        output = plugin.toJSONY(
          value,
          contextual ? { encode: (child) => convert(child, `${path}.plugin`, depth + 1) } : undefined,
        );
      }
    } finally {
      activeExtensions.delete(value);
    }
    if (contextual) {
      if (!isRecord(output)) fail(path, "invalid semantic plugin envelope");
      keys(output, path);
      assertJSON(output.$m, `${path}.$m`, false);
      if (
        !isRecord(output) ||
        !isRecord(output.$m) ||
        output.$m.type !== "object" ||
        output.$m.plugin !== semantic ||
        Object.hasOwn(output.$m, "id")
      )
        fail(path, "invalid semantic plugin envelope");
      // Child references can point to ancestors: validate the completed document below.
      return { ...output, $m: { ...output.$m, id: contextualId } } as JSONYNode;
    }
    validateJSONY(output);
    // Rebase extension-local graph identities to avoid collisions when composing documents.
    const anchors = new Map<string, string>();
    function collect(node: JSONYNode): void {
      if (node.$m.id) anchors.set(node.$m.id, `n${++nextId}`);
      if (node.$m.type === "array") (node as JSONYArray).$a.forEach(collect);
      if (node.$m.type === "object")
        for (const [k, child] of Object.entries(node)) if (k !== "$m") collect(child as JSONYNode);
    }
    function rebase(node: JSONYNode): JSONYNode {
      const meta = { ...node.$m, ...(node.$m.id ? { id: anchors.get(node.$m.id) } : {}) };
      if (node.$m.type === "array") return { $m: meta, $a: (node as JSONYArray).$a.map(rebase) } as JSONYNode;
      if (node.$m.type === "object")
        return Object.fromEntries([
          ["$m", meta],
          ...Object.entries(node)
            .filter(([k]) => k !== "$m")
            .map(([k, v]) => [k, rebase(v as JSONYNode)]),
        ]) as JSONYNode;
      return {
        $m: meta,
        $v: node.$m.local
          ? anchors.get((node as JSONYReference).$v)
          : (node as JSONYPrimitive | JSONYReference).$v,
      } as JSONYNode;
    }
    collect(output);
    let result = rebase(output);
    if (
      value !== null &&
      typeof value === "object" &&
      (result.$m.type === "object" || result.$m.type === "array")
    ) {
      const id = result.$m.id ?? `n${++nextId}`;
      result = { ...result, $m: { ...result.$m, id } } as JSONYNode;
      seen.set(value, id);
    }
    return result;
  }
  const result = convert(value, "$");
  validateJSONY(result);
  return result;
}
/** Index references, then allocate before hydrating; plugins own concrete semantics. */
export function y4js(input: JSONYInput, options: JSONYOptions = {}): unknown {
  return restoreDocument(input, options);
}
export function restoreDocument(
  input: JSONYInput,
  options: JSONYOptions,
  scalars?: Map<JSONYNode, unknown>,
  aliases?: Map<JSONYNode, Map<string, string>>,
): unknown;
/** @internal Compact parsing has already built and validated the node index. */
export function restoreDocument(
  input: JSONYNode,
  options: JSONYOptions,
  scalars: Map<JSONYNode, unknown>,
  aliases: Map<JSONYNode, Map<string, string>>,
  expanded: ReturnType<typeof indexExpanded> | undefined,
): unknown;
export function restoreDocument(
  input: JSONYInput,
  options: JSONYOptions,
  scalars?: Map<JSONYNode, unknown>,
  aliases?: Map<JSONYNode, Map<string, string>>,
  expanded?: ReturnType<typeof indexExpanded>,
): unknown {
  const root = expanded ? (input as JSONYNode) : normalizeJSONY(input);
  const plugins = options.plugins ?? defaultSystemPlugins;
  const ids = expanded?.anchors ?? new Map<string, JSONYNode>();
  const validated = expanded?.nodes ?? new Set<JSONYNode>();
  const values = new Map<JSONYNode, object>();
  const creating = new Set<JSONYNode>();
  function index(node: JSONYNode): void {
    validated.add(node);
    if (node.$m.id) ids.set(node.$m.id, node);
    if (node.$m.type === "array") (node as JSONYArray).$a.forEach(index);
    if (node.$m.type === "object")
      for (const [key, child] of Object.entries(node)) if (key !== "$m") index(child as JSONYNode);
  }
  let depth = 0;
  function restore(node: JSONYNode): unknown {
    if (!validated.has(node)) fail("$", "decode context requires a validated document node");
    if (++depth > 512) {
      depth--;
      fail("$", "restoration depth limit exceeded");
    }
    try {
      return decode(node);
    } finally {
      depth--;
    }
  }
  const context = { decode: restore };
  function decode(node: JSONYNode): unknown {
    if (node.$m.type === "reference") {
      if (!node.$m.local) fail("$", "external reference requires an application resolver");
      const target = ids.get((node as JSONYReference).$v);
      if (!target) fail("$", "dangling local reference");
      return restore(target);
    }
    if (scalars?.has(node)) return scalars.get(node);
    if (values.has(node)) return values.get(node);
    if (creating.has(node)) fail("$", "recursive plugin allocation");
    let plugin: JSONYSystemPlugin | undefined;
    if (Object.hasOwn(node.$m, "plugin")) {
      if (typeof node.$m.plugin !== "string" || node.$m.type !== "object")
        fail("$", "invalid plugin identity");
      if (plugins === defaultSystemPlugins) {
        if (Object.hasOwn(standardBySemantic, node.$m.plugin)) plugin = standardBySemantic[node.$m.plugin];
      } else {
        const matches = plugins.filter((p) => p.semantic === node.$m.plugin);
        if (matches.length === 1) plugin = matches[0];
      }
      if (!plugin?.create) fail("$", "missing or ambiguous restoration plugin");
    }
    if (plugin) {
      if (activeRestorations.has(node)) fail("$", "recursive restoration callback");
      if (activeRestorations.size >= 64) fail("$", "restoration nesting limit (64) exceeded");
      activeRestorations.add(node);
      try {
        creating.add(node);
        let value: object;
        try {
          const create = plugin.create;
          if (!create) fail("$", "missing restoration callback");
          value = create.call(plugin, node, context);
        } finally {
          creating.delete(node);
        }
        if (value === null || typeof value !== "object") fail("$", "plugin allocation must return an object");
        values.set(node, value);
        plugin.hydrate?.(value, node, context);
        return value;
      } finally {
        activeRestorations.delete(node);
      }
    }
    if (node.$m.jsNumber) return Number((node as JSONYPrimitive).$v);
    if (node.$m.type === "array") {
      const result: unknown[] = [];
      values.set(node, result);
      for (const child of (node as JSONYArray).$a) result.push(restore(child));
      return result;
    }
    if (node.$m.type === "object") {
      const result: Record<string, unknown> = {};
      values.set(node, result);
      if (expanded) {
        const names = aliases?.get(node);
        for (const key of Object.keys(node)) {
          if (key === "$m") continue;
          const name = names?.get(key) ?? key;
          const value = restore((node as Record<string, JSONYNode>)[key] as JSONYNode);
          if (name in result)
            Object.defineProperty(result, name, {
              value,
              enumerable: true,
              writable: true,
              configurable: true,
            });
          else result[name] = value;
        }
        return result;
      }
      for (const [key, child] of Object.entries(node))
        if (key !== "$m")
          Object.defineProperty(result, aliases?.get(node)?.get(key) ?? key, {
            value: restore(child as JSONYNode),
            enumerable: true,
            writable: true,
            configurable: true,
          });
      return result;
    }
    return (node as JSONYPrimitive).$v;
  }
  if (!expanded) index(root);
  return restore(root);
}
