// FILE: packages/core/src/plugin/Date.ts
import type { JSONYPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
/** @internal */
export function dateMilliseconds(value: unknown): number {
  if (Reflect.ownKeys(value as object).length) throw new TypeError("Date custom properties unsupported");
  const milliseconds = Date.prototype.getTime.call(value);
  if (!Number.isFinite(milliseconds)) throw new TypeError("invalid Date");
  return milliseconds;
}

/** @internal */
export function validMilliseconds(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && Math.abs(value) <= 8640000000000000;
}

export const DatePlugin: JSONYPlugin = {
  name: "Date",
  semantic: "jsony:js:Date:1",
  accepts: (v) => v instanceof Date && Object.getPrototypeOf(v) === Date.prototype,
  toJSONY(value, context) {
    const milliseconds = dateMilliseconds(value);
    return encodeFields("jsony:js:Date:1", { milliseconds }, context);
  },
  create(node, context) {
    fields(node, ["milliseconds"]);
    const milliseconds = read(node, "milliseconds", context);
    if (!validMilliseconds(milliseconds)) throw new TypeError("invalid Date milliseconds");
    return new Date(milliseconds);
  },
};
