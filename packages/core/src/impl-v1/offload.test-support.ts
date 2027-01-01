// FILE: packages/core/src/impl-v1/offload.test-support.ts
import { type JSONYNode, type JSONYPlugin, validateJSONY } from "../index.ts";
export type Kind = "text" | "blob" | "buffer" | "bytes";
export class Payload {
  constructor(
    readonly kind: Kind,
    readonly value: unknown,
  ) {}
}
function matches(kind: Kind, value: unknown): boolean {
  return kind === "text"
    ? typeof value === "string"
    : kind === "blob"
      ? value instanceof Blob
      : kind === "buffer"
        ? value instanceof ArrayBuffer
        : value instanceof Uint8Array;
}
export function objectStore() {
  const values = new Map<string, Payload>(),
    anchors = new Map<Payload, string>();
  let failWrite = false,
    failRead = false;
  const plugin: JSONYPlugin = {
    name: "test-offload",
    accepts: (v) => v instanceof Payload,
    toJSONY(value) {
      if (failWrite) throw new Error("offload failed");
      const payload = value as Payload;
      if (!matches(payload.kind, payload.value)) throw new TypeError("wrong payload type");
      let anchor = anchors.get(payload);
      if (!anchor) {
        anchor = `memory:${values.size + 1}`;
        anchors.set(payload, anchor);
        values.set(anchor, payload);
      }
      return { $m: { type: "reference", exact: `payload:${payload.kind}` }, $v: anchor };
    },
  };
  function load(node: JSONYNode): unknown {
    validateJSONY(node);
    if (failRead) throw new Error("load failed");
    if (node.$m.type !== "reference" || node.$m.local) throw new TypeError("external reference required");
    const anchor = (node as { $v: string }).$v,
      payload = values.get(anchor);
    if (!payload) throw new Error("missing anchor");
    if (node.$m.exact !== `payload:${payload.kind}` || !matches(payload.kind, payload.value))
      throw new TypeError("corrupt payload");
    return payload.value;
  }
  return {
    plugin,
    load,
    values,
    set failWrite(value: boolean) {
      failWrite = value;
    },
    set failRead(value: boolean) {
      failRead = value;
    },
  };
}
