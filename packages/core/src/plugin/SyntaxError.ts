// FILE: packages/core/src/plugin/SyntaxError.ts
import type { JSONYPlugin } from "../contracts/types.ts";
import { encodeFields, fields, read } from "./support.ts";
export const SyntaxErrorPlugin: JSONYPlugin = {
  name: "SyntaxError",
  semantic: "jsony:js:SyntaxError:1",
  accepts: (v) => v instanceof SyntaxError && Object.getPrototypeOf(v) === SyntaxError.prototype,
  toJSONY(value, context) {
    const v = value as SyntaxError;
    const extras: Record<string, unknown> = {};
    for (const key of Reflect.ownKeys(v)) {
      if (key === "stack") continue;
      const descriptor = Object.getOwnPropertyDescriptor(v, key);
      if (!descriptor) throw new TypeError("missing property descriptor");
      if (typeof key !== "string" || !("value" in descriptor))
        throw new TypeError("SyntaxError data properties required");
      if (["message", "name", "cause"].includes(key)) continue;
      if (!descriptor.enumerable || key.startsWith("$"))
        throw new TypeError("unsupported SyntaxError property");
      Object.defineProperty(extras, key, { value: descriptor.value, enumerable: true });
    }
    if (typeof v.message !== "string" || typeof v.name !== "string")
      throw new TypeError("invalid SyntaxError message/name");
    const hasCause = Object.hasOwn(v, "cause");
    return encodeFields(
      "jsony:js:SyntaxError:1",
      { message: v.message, name: v.name, hasCause, cause: hasCause ? v.cause : null, extras },
      context,
    );
  },
  create(node, context) {
    fields(node, ["message", "name", "hasCause", "cause", "extras"]);
    const message = read(node, "message", context),
      name = read(node, "name", context);
    if (typeof message !== "string" || typeof name !== "string")
      throw new TypeError("invalid SyntaxError message/name");
    const value = new SyntaxError(message);
    delete value.stack;
    Object.defineProperty(value, "name", { value: name, writable: true, configurable: true });
    return value;
  },
  hydrate(value, node, context) {
    const target = value as SyntaxError;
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
      throw new TypeError("invalid SyntaxError details");
    if (hasCause)
      Object.defineProperty(target, "cause", { value: cause, writable: true, configurable: true });
    for (const [key, entry] of Object.entries(extras)) {
      if (["message", "name", "cause", "stack"].includes(key) || key.startsWith("$"))
        throw new TypeError("reserved SyntaxError detail");
      Object.defineProperty(target, key, {
        value: entry,
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
  },
};
