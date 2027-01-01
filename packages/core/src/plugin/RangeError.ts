// FILE: packages/core/src/plugin/RangeError.ts
import type { JSONYPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const RangeErrorPlugin: JSONYPlugin = {
  name: "RangeError",
  semantic: "jsony:js:RangeError:1",
  accepts: (v) => v instanceof RangeError && Object.getPrototypeOf(v) === RangeError.prototype,
  toJSONY(value, context) {
    const v = value as RangeError;
    const extras: Record<string, unknown> = {};
    for (const key of Reflect.ownKeys(v)) {
      if (key === "stack") continue;
      const descriptor = Object.getOwnPropertyDescriptor(v, key);
      if (!descriptor) throw new TypeError("missing property descriptor");
      if (typeof key !== "string" || !("value" in descriptor))
        throw new TypeError("RangeError data properties required");
      if (["message", "name", "cause"].includes(key)) continue;
      if (!descriptor.enumerable || key.startsWith("$"))
        throw new TypeError("unsupported RangeError property");
      Object.defineProperty(extras, key, { value: descriptor.value, enumerable: true });
    }
    if (typeof v.message !== "string" || typeof v.name !== "string")
      throw new TypeError("invalid RangeError message/name");
    const hasCause = Object.hasOwn(v, "cause");
    return encodeFields(
      "jsony:js:RangeError:1",
      { message: v.message, name: v.name, hasCause, cause: hasCause ? v.cause : null, extras },
      context,
    );
  },
  create(node, context) {
    fields(node, ["message", "name", "hasCause", "cause", "extras"]);
    const message = read(node, "message", context),
      name = read(node, "name", context);
    if (typeof message !== "string" || typeof name !== "string")
      throw new TypeError("invalid RangeError message/name");
    const value = new RangeError(message);
    delete value.stack;
    Object.defineProperty(value, "name", { value: name, writable: true, configurable: true });
    return value;
  },
  hydrate(value, node, context) {
    const target = value as RangeError;
    const hasCause = read(node, "hasCause", context),
      cause = read(node, "cause", context),
      extras = read(node, "extras", context);
    if (
      typeof hasCause !== "boolean" ||
      (!hasCause && cause !== null) ||
      extras === null ||
      typeof extras !== "object" ||
      Object.getPrototypeOf(extras) !== Object.prototype
    )
      throw new TypeError("invalid RangeError details");
    if (hasCause)
      Object.defineProperty(target, "cause", { value: cause, writable: true, configurable: true });
    for (const [key, entry] of Object.entries(extras)) {
      if (["message", "name", "cause", "stack"].includes(key) || key.startsWith("$"))
        throw new TypeError("reserved RangeError detail");
      Object.defineProperty(target, key, {
        value: entry,
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
  },
};
