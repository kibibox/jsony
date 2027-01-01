// FILE: packages/core/src/plugin/Date.ts
import type { JSONYPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const DatePlugin: JSONYPlugin = {
  name: "Date",
  semantic: "jsony:js:Date:1",
  accepts: (v) => v instanceof Date && Object.getPrototypeOf(v) === Date.prototype,
  toJSONY(value, context) {
    if (Reflect.ownKeys(value as object).length) throw new TypeError("Date custom properties unsupported");
    const milliseconds = Date.prototype.getTime.call(value);
    if (!Number.isFinite(milliseconds)) throw new TypeError("invalid Date");
    return encodeFields("jsony:js:Date:1", { milliseconds }, context);
  },
  create(node, context) {
    fields(node, ["milliseconds"]);
    const milliseconds = read(node, "milliseconds", context);
    if (
      typeof milliseconds !== "number" ||
      !Number.isInteger(milliseconds) ||
      Math.abs(milliseconds) > 8640000000000000
    )
      throw new TypeError("invalid Date milliseconds");
    return new Date(milliseconds);
  },
};
