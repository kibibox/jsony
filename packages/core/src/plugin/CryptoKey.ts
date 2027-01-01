// FILE: packages/core/src/plugin/CryptoKey.ts
import type { JSONYAsyncPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const CryptoKeyPlugin: JSONYAsyncPlugin = {
  kind: "async",
  name: "CryptoKey",
  semantic: "jsony:js:CryptoKey-description:1",
  accepts: (value) =>
    typeof CryptoKey !== "undefined" &&
    value instanceof CryptoKey &&
    (Object.getPrototypeOf(value) === CryptoKey.prototype ||
      (Object.getPrototypeOf(Object.getPrototypeOf(value)) === CryptoKey.prototype &&
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(value), "constructor")?.value === CryptoKey)),
  async toJSONYAsync(value, context) {
    if (Object.getOwnPropertyNames(value as object).length)
      throw new TypeError("custom properties unsupported");
    const key = value as CryptoKey;
    // Deliberately no exportKey call and no handle, key material or live authority.
    return encodeFields(
      "jsony:js:CryptoKey-description:1",
      {
        type: key.type,
        extractable: key.extractable,
        algorithm: key.algorithm,
        usages: Array.from(key.usages),
      },
      context,
    );
  },
  create(node, context) {
    fields(node, ["type", "extractable", "algorithm", "usages"]);
    const type = read(node, "type", context),
      extractable = read(node, "extractable", context),
      algorithm = read(node, "algorithm", context),
      usages = read(node, "usages", context);
    if (
      !["secret", "private", "public"].includes(type as string) ||
      typeof extractable !== "boolean" ||
      !algorithm ||
      typeof algorithm !== "object" ||
      !Array.isArray(usages) ||
      usages.some((v) => typeof v !== "string")
    )
      throw new TypeError("invalid CryptoKey description");
    return Object.freeze({ kind: "CryptoKey-description", type, extractable, algorithm, usages });
  },
};
