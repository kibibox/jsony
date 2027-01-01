// FILE: packages/core/src/plugin/Set.ts
import type { JSONYPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const SetPlugin: JSONYPlugin = {
  name: "Set",
  semantic: "jsony:js:Set:1",
  accepts: (v) => v instanceof Set && Object.getPrototypeOf(v) === Set.prototype,
  toJSONY(value, context) {
    const v = value as Set<unknown>;
    if (Reflect.ownKeys(v).length) throw new TypeError("Set custom properties unsupported");
    return encodeFields("jsony:js:Set:1", { entries: Array.from(v.values()) }, context);
  },
  create(node) {
    fields(node, ["entries"]);
    return new Set();
  },
  hydrate(value, node, context) {
    const entries = read(node, "entries", context);
    if (!Array.isArray(entries)) throw new TypeError("invalid Set entries");
    const target = value as Set<unknown>;
    for (const entry of entries) {
      if (target.has(entry)) throw new TypeError("duplicate Set value");
      target.add(entry);
    }
  },
};
