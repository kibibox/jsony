// FILE: packages/core/src/impl-v1/async.ts
import { normalizeJSONY } from "../contracts/json.ts";
import type { JSONYNode, JSONYAsyncContext, JSONYObject, JSONYSystemPlugin } from "../contracts/types.ts";
import { assertJSON, fail, isRecord, keys, validateJSONY } from "../contracts/validate.ts";
import { js4y } from "./javascript.ts";

/** Graph assembly is synchronous; async fragments settle before canonical validation.
 * Fragments returned by encode belong to this graph and must not be inspected while pending.
 */
export async function asyncGraph(
  value: unknown,
  plugins: readonly JSONYSystemPlugin[],
  nested: (value: unknown, active: Set<unknown>) => Promise<JSONYNode>,
  stringify: (node: JSONYNode) => string,
  active = new Set<unknown>(),
  invoke: <T>(run: () => T, active: Set<unknown>) => T = (run) => run(),
  checkView?: (value: unknown) => void,
): Promise<JSONYNode> {
  const seen = new Map<object, JSONYNode>();
  const aliases = new Map<JSONYNode, JSONYNode>();
  const pending: (() => Promise<void>)[] = [];
  let nextId = 0;

  const reference = (id: string): JSONYNode => ({ $m: { type: "reference", local: true }, $v: id });
  function standalone(node: JSONYNode, identity = true): JSONYNode {
    validateJSONY(node);
    const anchors = new Map<string, string>();
    function collect(n: JSONYNode): void {
      if (n.$m.id) anchors.set(n.$m.id, `n${++nextId}`);
      if (n.$m.type === "array") for (const c of (n as { $a: readonly JSONYNode[] }).$a) collect(c);
      if (n.$m.type === "object")
        for (const [k, c] of Object.entries(n)) if (k !== "$m") collect(c as JSONYNode);
    }
    collect(node);
    function copy(n: JSONYNode): JSONYNode {
      const m = { ...n.$m, ...(n.$m.id ? { id: anchors.get(n.$m.id) } : {}) };
      if (n.$m.type === "array")
        return { $m: m, $a: (n as { $a: readonly JSONYNode[] }).$a.map(copy) } as JSONYNode;
      if (n.$m.type === "object")
        return Object.fromEntries([
          ["$m", m],
          ...Object.entries(n)
            .filter(([k]) => k !== "$m")
            .map(([k, v]) => [k, copy(v as JSONYNode)]),
        ]) as JSONYNode;
      return {
        $m: m,
        $v: n.$m.local ? anchors.get((n as { $v: string }).$v) : (n as { $v: unknown }).$v,
      } as JSONYNode;
    }
    let output = copy(node);
    if (identity && (output.$m.type === "object" || output.$m.type === "array") && !output.$m.id)
      output = { ...output, $m: { ...output.$m, id: `n${++nextId}` } } as JSONYNode;
    return output;
  }
  function encode(v: unknown, depth = 0): JSONYNode {
    if (depth >= 256) fail("$async", "depth limit exceeded");
    if (v === null || typeof v !== "object") {
      const output = invoke(() => js4y(v, { plugins: plugins.filter((p) => !("kind" in p)) }), active);
      return v === null || ["string", "number", "boolean"].includes(typeof v)
        ? output
        : standalone(output, false);
    }
    checkView?.(v);
    const old = seen.get(v);
    if (old) return old.$m.id ? reference(old.$m.id) : old;
    if (active.has(v)) fail("$async", "recursive async extension");
    let hook: unknown;
    for (let owner: object | null = v; owner; owner = Object.getPrototypeOf(owner)) {
      const d = Object.getOwnPropertyDescriptor(owner, "toJSONY");
      if (!d) continue;
      if (!("value" in d)) fail("$async", "toJSONY accessor unsupported");
      hook = d.value;
      break;
    }
    const container = Array.isArray(v) || isRecord(v);
    const names = container ? keys(v, "$async") : [];
    for (const key of names) if (key.startsWith("$")) fail("$async", "reserved $ property");
    if (typeof hook === "function") {
      if (active.size >= 64) fail("$async", "extension nesting limit exceeded");
      active.add(v);
      try {
        const result = standalone(invoke(() => (hook as () => JSONYNode).call(v), active));
        seen.set(v, result);
        return result;
      } finally {
        active.delete(v);
      }
    }
    if (container) {
      const m = { type: Array.isArray(v) ? "array" : "object", id: `n${++nextId}` };
      const result = { $m: m } as JSONYNode;
      seen.set(v, result);
      if (Array.isArray(v)) Object.assign(result, { $a: v.map((child) => encode(child, depth + 1)) });
      else
        for (const key of names)
          Object.defineProperty(result, key, {
            value: encode((v as Record<string, unknown>)[key], depth + 1),
            enumerable: true,
          });
      return result;
    }
    if (active.size >= 64) fail("$async", "extension nesting limit exceeded");
    active.add(v);
    let matches: JSONYSystemPlugin[];
    try {
      matches = plugins.filter((p) => {
        const claim = invoke(() => p.accepts(v), active);
        if (typeof claim !== "boolean") {
          // Recognition is synchronous. Observe an invalid native Promise's rejection
          // so reporting the contract error does not leave an unhandled async failure.
          if ((claim as unknown) instanceof Promise)
            Promise.prototype.then.call(
              claim,
              () => undefined,
              () => undefined,
            );
          fail("$async", "accepts must return boolean");
        }
        return claim;
      });
    } finally {
      active.delete(v);
    }
    if (matches.length !== 1)
      fail("$async", matches.length ? "ambiguous conversion plugins" : "unsupported JavaScript value");
    const found = matches[0];
    if (!found) fail("$async", "unsupported JavaScript value");
    const plugin: JSONYSystemPlugin = found;
    const result = { $m: { type: "null" }, $v: null } as JSONYNode;
    seen.set(v, result);
    let open = true;
    function assertOpen(): void {
      if (!open) fail("$async", "plugin context is closed");
    }
    const context: JSONYAsyncContext = {
      encode: (child) => {
        assertOpen();
        return encode(child, depth + 1);
      },
      enrich: async (child) => {
        assertOpen();
        return nested(child, active);
      },
      stringify: async (child) => {
        assertOpen();
        return stringify(await nested(child, active));
      },
    };
    function finish(output: JSONYNode): void {
      if (!plugin.semantic) {
        aliases.set(result, standalone(output));
        return;
      }
      if (!isRecord(output)) fail("$async", "invalid semantic plugin envelope");
      keys(output, "$async");
      assertJSON(output.$m, "$async.$m", false);
      if (
        !isRecord(output.$m) ||
        output.$m.type !== "object" ||
        output.$m.plugin !== plugin.semantic ||
        Object.hasOwn(output.$m, "id")
      )
        fail("$async", "invalid semantic plugin envelope");
      const id = result.$m.id;
      for (const key of Object.keys(result)) delete (result as unknown as Record<string, unknown>)[key];
      Object.assign(result, output, { $m: { ...output.$m, id } });
    }
    if (plugin.semantic) {
      if (!plugin.create) fail("$async", "invalid semantic plugin");
      Object.assign(result, { $m: { type: "object", id: `n${++nextId}`, plugin: plugin.semantic } });
      delete (result as unknown as Record<string, unknown>).$v;
    }
    if ("kind" in plugin) {
      pending.push(async () => {
        if (active.size >= 64) fail("$async", "extension nesting limit exceeded");
        active.add(v);
        try {
          const materialize = plugin.materialize;
          const toJSONYAsync = plugin.toJSONYAsync;
          if (materialize) {
            const materialized = await invoke(() => materialize.call(plugin, v), active);
            if (materialized.value === v) fail("$async", "recursive materialization");
            if (isRecord(materialized.value) && Object.hasOwn(materialized.value, "$m"))
              aliases.set(result, standalone(normalizeJSONY(materialized.value as JSONYNode)));
            else aliases.set(result, encode(materialized.value, depth + 1));
          } else if (toJSONYAsync) finish(await invoke(() => toJSONYAsync.call(plugin, v, context), active));
          else fail("$async", "invalid async plugin");
        } finally {
          open = false;
          active.delete(v);
        }
      });
    } else {
      active.add(v);
      try {
        finish(invoke(() => plugin.toJSONY(v, plugin.semantic ? context : undefined), active));
      } finally {
        open = false;
        active.delete(v);
      }
    }
    return result;
  }
  const root = encode(value);
  for (const run of pending) await run();
  const emitted = new Set<string>();
  const resolving = new Set<JSONYNode>();
  function resolve(node: JSONYNode, depth = 0): JSONYNode {
    if (depth >= 256) fail("$async", "depth limit exceeded");
    if (!isRecord(node as unknown)) fail("$async", "expected canonical node");
    keys(node, "$async");
    assertJSON(node.$m, "$async.$m", false);
    if (!isRecord(node.$m as unknown)) fail("$async", "malformed metadata");
    const target = aliases.get(node);
    if (target) {
      if (target.$m.id && emitted.has(target.$m.id)) return reference(target.$m.id);
      if (resolving.has(node)) fail("$async", "recursive materialization alias");
      resolving.add(node);
      try {
        return resolve(target, depth + 1);
      } finally {
        resolving.delete(node);
      }
    }
    if (node.$m.id) {
      if (emitted.has(node.$m.id)) fail("$async", "duplicate local id");
      emitted.add(node.$m.id);
    }
    if (node.$m.type === "array")
      return {
        ...node,
        $a: (node as { $a: readonly JSONYNode[] }).$a.map((n) => resolve(n, depth + 1)),
      } as JSONYNode;
    if (node.$m.type === "object")
      return Object.fromEntries([
        ["$m", node.$m],
        ...Object.entries(node)
          .filter(([k]) => k !== "$m")
          .map(([k, n]) => [k, resolve(n as JSONYNode, depth + 1)]),
      ]) as JSONYObject;
    return node;
  }
  const result = resolve(root);
  validateJSONY(result);
  return result;
}
