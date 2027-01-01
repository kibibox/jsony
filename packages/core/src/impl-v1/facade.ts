// FILE: packages/core/src/impl-v1/facade.ts
import { json4y, normalizeJSONY, y4json } from "../contracts/json.ts";
import type { JSONValue, JSONYNode, JSONYSystemPlugin } from "../contracts/types.ts";
import { isRecord, keys } from "../contracts/validate.ts";
import { defaultSystemPlugins } from "../plugin/index.ts";
import { asyncGraph } from "./async.ts";
import { js4y } from "./javascript.ts";

let active: readonly JSONYSystemPlugin[] = defaultSystemPlugins;
let operation: readonly JSONYSystemPlugin[] | undefined;
let asyncGuards: Set<unknown> | undefined;
function snapshot<T>(run: (plugins: readonly JSONYSystemPlugin[]) => T): T {
  const previous = operation;
  const plugins = previous ?? active;
  operation = plugins;
  try {
    return run(plugins);
  } finally {
    operation = previous;
  }
}
function requiresJS(value: unknown): boolean {
  // Classify without expanding a shared DAG into an exponential JSON tree.
  const seen = new Set<object>();
  function needsJS(v: unknown, depth = 0): boolean {
    if (v === null || typeof v === "string" || typeof v === "boolean") return false;
    if (typeof v === "number") return !Number.isFinite(v);
    if (typeof v !== "object" || (!Array.isArray(v) && !isRecord(v)) || depth >= 256) return true;
    if (seen.has(v)) return true;
    seen.add(v);
    let fields: string[];
    try {
      fields = keys(v, "$ingress");
    } catch {
      return true;
    }
    return fields.some((key) => needsJS((v as Record<string, unknown>)[key], depth + 1));
  }
  return needsJS(value);
}
function ingress(value: unknown, plugins: readonly JSONYSystemPlugin[]): JSONYNode {
  if (isRecord(value) && Object.hasOwn(value, "$m")) return normalizeJSONY(value as JSONYNode);
  return requiresJS(value) ? js4y(value, { plugins }) : json4y(value as JSONValue);
}
async function asyncIngress(
  value: unknown,
  plugins: readonly JSONYSystemPlugin[],
  active = new Set<unknown>(),
): Promise<JSONYNode> {
  if (active.has(value)) throw new TypeError("recursive async extension");
  if (isRecord(value) && Object.hasOwn(value, "$m")) return normalizeJSONY(value as JSONYNode);
  if (!requiresJS(value)) return json4y(value as JSONValue);
  return asyncGraph(
    value,
    plugins,
    (child, guards) => asyncIngress(child, plugins, guards),
    text,
    active,
    (run, guards) => {
      const previous = operation,
        previousGuards = asyncGuards;
      operation = plugins;
      asyncGuards = guards;
      try {
        return run();
      } finally {
        operation = previous;
        asyncGuards = previousGuards;
      }
    },
  );
}
export function snapshotPlugins(plugins: readonly JSONYSystemPlugin[]): readonly JSONYSystemPlugin[] {
  if (!Array.isArray(plugins)) throw new TypeError("plugins must be an array");
  const next = plugins.map((plugin) => {
    if (
      !plugin ||
      typeof plugin.name !== "string" ||
      typeof plugin.accepts !== "function" ||
      ("kind" in plugin
        ? plugin.kind !== "async" ||
          (typeof plugin.toJSONYAsync !== "function" && typeof plugin.materialize !== "function") ||
          (plugin.toJSONYAsync !== undefined && plugin.materialize !== undefined) ||
          (plugin.materialize !== undefined && plugin.semantic !== undefined)
        : typeof plugin.toJSONY !== "function") ||
      (plugin.semantic !== undefined &&
        (typeof plugin.semantic !== "string" || !plugin.semantic || typeof plugin.create !== "function")) ||
      (plugin.hydrate !== undefined && typeof plugin.hydrate !== "function")
    )
      throw new TypeError("invalid plugin configuration");
    return Object.freeze({
      ...plugin,
      name: plugin.name,
      accepts: plugin.accepts,
      ...("kind" in plugin
        ? {
            kind: "async" as const,
            ...(plugin.toJSONYAsync ? { toJSONYAsync: plugin.toJSONYAsync } : {}),
            ...(plugin.materialize ? { materialize: plugin.materialize } : {}),
          }
        : { toJSONY: plugin.toJSONY }),
      ...(plugin.semantic === undefined ? {} : { semantic: plugin.semantic }),
      ...(plugin.create === undefined ? {} : { create: plugin.create }),
      ...(plugin.hydrate === undefined ? {} : { hydrate: plugin.hydrate }),
    });
  });
  return Object.freeze(next);
}
function applyPlugins(plugins: readonly JSONYSystemPlugin[]): void {
  active = snapshotPlugins(plugins);
}
// Native JSON.stringify erases -0, including in canonical metadata. Emit valid -0 text.
function text(value: unknown): string {
  if (typeof value === "number" && Object.is(value, -0)) return "-0";
  if (Array.isArray(value)) return `[${value.map(text).join(",")}]`;
  if (value !== null && typeof value === "object")
    return `{${Object.entries(value)
      .map(([key, child]) => `${JSON.stringify(key)}:${text(child)}`)
      .join(",")}}`;
  const result = JSON.stringify(value);
  if (result === undefined) throw new TypeError("unserializable value");
  return result;
}
/** Everyday API. Re-entrant operations inherit the enclosing operation's snapshot. */
export const documentFacade = Object.freeze({
  parse(value: string): JSONYNode {
    return snapshot(() => {
      if (typeof value !== "string") throw new TypeError("parse requires serialized text");
      return normalizeJSONY(JSON.parse(value));
    });
  },
  enrich(value: unknown): JSONYNode {
    return snapshot((plugins) => ingress(value, plugins));
  },
  plain(value: unknown): JSONValue {
    return snapshot((plugins) => y4json(ingress(value, plugins)));
  },
  stringify(value: unknown): string {
    return snapshot((plugins) => text(ingress(value, plugins)));
  },
  simplify(value: unknown): string {
    return snapshot((plugins) => text(y4json(ingress(value, plugins))));
  },
  asyncEnrich(value: unknown): Promise<JSONYNode> {
    return asyncIngress(value, operation ?? active, asyncGuards);
  },
  asyncStringify(value: unknown): Promise<string> {
    return asyncIngress(value, operation ?? active, asyncGuards).then(text);
  },
  applyPlugins,
  defaultPlugins: defaultSystemPlugins,
});
