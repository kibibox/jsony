// FILE: packages/core/src/plugin/Map.ts
import type { JSONYPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const MapPlugin: JSONYPlugin = {
  name: "Map",
  semantic: "jsony:js:Map:1",
  accepts: (v) => v instanceof Map && Object.getPrototypeOf(v) === Map.prototype,
  toJSONY(value, context) {
    const v = value as Map<unknown, unknown>;
    if (Reflect.ownKeys(v).length) throw new TypeError("Map custom properties unsupported");
    return encodeFields("jsony:js:Map:1", { entries: Array.from(v.entries()) }, context);
  },
  create(node) {
    fields(node, ["entries"]);
    return new Map();
  },
  hydrate(value, node, context) {
    const entries = read(node, "entries", context);
    if (!Array.isArray(entries)) throw new TypeError("invalid Map entries");
    const target = value as Map<unknown, unknown>;
    for (const entry of entries) {
      if (!Array.isArray(entry) || entry.length !== 2) throw new TypeError("invalid Map entry");
      if (target.has(entry[0])) throw new TypeError("duplicate Map key");
      target.set(entry[0], entry[1]);
    }
  },
};
