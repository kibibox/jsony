// FILE: website/src/client/lab.ts
import { JSONY, js4y, y4js } from "@kibibox/jsony";
import { CBOR } from "@kibibox/jsony-cbor";
import { MessagePack } from "@kibibox/jsony-msgpack";
import { BSON } from "@kibibox/jsony-bson";

const get = (id: string) => document.getElementById(id)!;
const select = (id: string) => get(id) as HTMLSelectElement;
const input = get("custom") as HTMLTextAreaElement;
const customer = () => ({ name: "Alice" });
function graph(mode: string) {
  const buyer = customer();
  const order: Record<string, unknown> = {
    buyer,
    recipient: mode === "Independent objects" ? customer() : buyer,
  };
  if (mode === "Circular object") order.self = order;
  if (mode === "Mutual references") Object.assign(buyer, { order });
  return order;
}
const samples: Record<string, () => unknown> = {
  "Shared customer": () => graph("Shared customer"),
  "Independent objects": () => graph("Independent objects"),
  "Circular object": () => graph("Circular object"),
  "Mutual references": () => graph("Mutual references"),
  "Ordinary object": () => ({ name: "Coffee", price: 4.5, active: true }),
  "Nested object": () => ({ order: { items: [{ qty: 2 }] } }),
  Date: () => new Date(42),
  BigInt: () => 2n ** 80n,
  "Explicit undefined": () => ({ note: undefined }),
  "Signed zero": () => -0,
  "Non-finite numbers": () => [NaN, Infinity, -Infinity],
  Map: () => new Map([["alice", 42]]),
  Set: () => new Set([1, 2]),
  "Typed array": () => new Uint16Array([1, 256, 65535]),
  "Binary attachment": () => ({ data: new Uint8Array(1024).fill(42) }),
  "Mixed record": () =>
    Object.assign(graph("Circular object"), {
      created: new Date(42),
      id: 2n ** 80n,
      note: undefined,
      bytes: Uint8Array.of(1, 2, 3),
    }),
  "Custom JSON": () => {
    if (input.value.length > 8192) throw Error("Maximum 8192 characters");
    const value: unknown = JSON.parse(input.value);
    let remaining = 1000;
    function bound(v: unknown, d: number) {
      if (--remaining < 0 || d > 24) throw Error("Limit of 1000 values and 24 levels");
      if (v && typeof v === "object") for (const child of Object.values(v)) bound(child, d + 1);
    }
    bound(value, 0);
    return value;
  },
};
const formats = ["Native JSON", "Compact JSONY", "Annotated V1", "CBOR", "MessagePack", "BSON"];
function round(value: unknown, name: string) {
  const codec = ({ CBOR, MessagePack, BSON } as const)[name as "CBOR" | "MessagePack" | "BSON"];
  if (codec) {
    const bytes = codec.encode(value);
    return {
      size: bytes.byteLength,
      wire:
        Array.from(bytes.slice(0, 512), (n) => n.toString(16).padStart(2, "0")).join(" ") +
        (bytes.length > 512 ? " … (hex preview)" : ""),
      copy: codec.decode(bytes),
    };
  }
  const compact = name === formats[1],
    annotated = name === formats[2];
  const wire = compact ? JSONY.stringify(value) : JSON.stringify(annotated ? js4y(value) : value);
  if (wire === undefined) throw Error("No JSON text produced");
  return {
    wire,
    size: new TextEncoder().encode(wire).length,
    copy: compact ? JSONY.parse(wire) : annotated ? y4js(JSON.parse(wire)) : (JSON.parse(wire) as unknown),
  };
}
function describe(value: unknown) {
  const seen = new Map<object, number>();
  function visit(v: unknown, d = 0): string {
    if (typeof v === "string") return JSON.stringify(v);
    if (!v || typeof v !== "object")
      return Object.is(v, -0) ? "-0" : String(v) + (typeof v === "bigint" ? "n" : "");
    if (seen.has(v)) return "↩ #" + seen.get(v);
    if (d > 6 || seen.size > 64) return "…";
    seen.set(v, seen.size + 1);
    const id = "#" + seen.size + " ";
    if (v instanceof Date) return id + "Date(" + v.toISOString() + ")";
    if (v instanceof Map || v instanceof Set) return id + v.constructor.name + " " + visit([...v], d + 1);
    if (ArrayBuffer.isView(v))
      return (
        id +
        v.constructor.name +
        " (" +
        v.byteLength +
        " bytes) " +
        Array.from(new Uint8Array(v.buffer, v.byteOffset, Math.min(v.byteLength, 16))).join(" ") +
        (v.byteLength > 16 ? " …" : "")
      );
    const pad = "  ".repeat(d);
    return (
      id +
      (Array.isArray(v) ? "[" : "{") +
      "\n" +
      Object.entries(v)
        .slice(0, 24)
        .map(([k, x]) => pad + "  " + JSON.stringify(k) + " → " + visit(x, d + 1))
        .join(",\n") +
      (Object.keys(v).length > 24 ? " …" : "") +
      "\n" +
      pad +
      (Array.isArray(v) ? "]" : "}")
    );
  }
  return visit(value);
}
function verify(a: unknown, b: unknown) {
  const checks = new Map<string, boolean>(),
    seen = new Map<object, object>(),
    targets = new Set<object>();
  const check = (label: string, ok: boolean) => checks.set(label, ok && (checks.get(label) ?? true));
  function compare(x: unknown, y: unknown) {
    if (!x || typeof x !== "object") {
      check(
        x === undefined
          ? "Explicit undefined"
          : typeof x === "bigint"
            ? "BigInt"
            : Object.is(x, -0)
              ? "Signed zero"
              : "Values",
        Object.is(x, y),
      );
      return;
    }
    if (!y || typeof y !== "object") {
      check(x instanceof Date ? "Date" : "Object type", false);
      return;
    }
    if (seen.has(x)) {
      check(x === a ? "Circular identity" : "Shared identity", seen.get(x) === y);
      return;
    }
    check("Distinct nodes", !targets.has(y));
    seen.set(x, y);
    targets.add(y);
    if (x instanceof Date) {
      check("Date", y instanceof Date && x.getTime() === y.getTime());
      return;
    }
    if (x instanceof Map || x instanceof Set) {
      const ok = x instanceof Map ? y instanceof Map : y instanceof Set;
      check(x.constructor.name, ok);
      if (ok) compare([...x], [...(y as Map<unknown, unknown> | Set<unknown>)]);
      return;
    }
    if (ArrayBuffer.isView(x)) {
      const bytes = new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
      check(
        "Binary bytes",
        ArrayBuffer.isView(y) &&
          x.constructor === y.constructor &&
          x.byteLength === y.byteLength &&
          bytes.every((n, i) => n === new Uint8Array(y.buffer, y.byteOffset, y.byteLength)[i]),
      );
      return;
    }
    check("Shape", Array.isArray(x) === Array.isArray(y) && Object.keys(x).length === Object.keys(y).length);
    for (const [k, v] of Object.entries(x)) {
      if (!Object.hasOwn(y, k)) {
        check(v === undefined ? "Explicit undefined" : "Own field", false);
        continue;
      }
      compare(v, Reflect.get(y, k));
    }
  }
  compare(a, b);
  return Array.from(checks, ([name, pass]) => name + (pass ? " ✓" : " lost")).join("   ·   ");
}
const sample = select("sample"),
  format = select("format");
const graphs = !!get("graph");
for (const name of Object.keys(samples).slice(0, graphs ? 4 : undefined)) sample.add(new Option(name, name));
for (const name of formats) format.add(new Option(name, name));
format.selectedIndex = 1;
const show = (id: string, s: string) => {
  get(id).textContent = s.length > 4096 ? s.slice(0, 4096) + " … (preview)" : s;
};
// The graph samples use only these named edges. Derive targets from actual references.
function draw(id: string, value: unknown) {
  if (!graphs || !value || typeof value !== "object") return;
  const root = value as { buyer: { order?: unknown }; recipient: object; self?: object };
  const shared = root.buyer === root.recipient;
  const back = root.self === root ? "self" : root.buyer.order === root ? "buyer.order" : "";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 280 128");
  svg.setAttribute("role", "img");
  svg.setAttribute(
    "aria-label",
    "Buyer and recipient are " +
      (shared ? "shared" : "distinct") +
      (back ? ", " + back + " points to order" : ""),
  );
  function add(tag: string, attrs: Record<string, string>, text = "") {
    const child = document.createElementNS(svg.namespaceURI, tag);
    for (const [k, v] of Object.entries(attrs)) child.setAttribute(k, v);
    child.textContent = text;
    svg.append(child);
  }
  for (const [i, label] of ["buyer", "recipient"].entries()) {
    const y = i ? 77 : 26,
      ty = shared ? 52 : y;
    add("path", {
      d: "M80 " + y + " L169 " + ty + " l-7 -6 m7 6 l-7 6",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "2",
    });
    add("text", { x: "40", y: String(y + 4) }, label);
    if (!shared || !i) {
      add("rect", { x: "174", y: String(ty - 17), width: "102", height: "34", rx: "6" });
      add("text", { x: "225", y: String(ty + 4) }, "Alice #" + (i + 2));
    }
  }
  if (back) add("text", { x: "140", y: "115" }, back + " ↩ Order #1");
  get(id + "Map").replaceChildren(svg);
}
function render() {
  input.hidden = sample.value !== "Custom JSON";
  for (const id of ["original", "restored", "wire", "native", "size", "checks"]) show(id, "");
  try {
    const value = samples[sample.value]!();
    show("original", describe(value));
    draw("original", value);
    try {
      const n = round(value, formats[0]!);
      show("native", n.size + " bytes · " + verify(value, n.copy) + "\n" + n.wire);
    } catch (e) {
      show("native", String(e));
    }
    const { wire, copy, size } = round(value, format.value);
    show("size", size + " bytes" + (format.selectedIndex >= 3 ? " · hex" : " · UTF-8"));
    show("wire", wire);
    show("restored", describe(copy));
    draw("restored", copy);
    show("checks", verify(value, copy));
  } catch (e) {
    show("checks", "Cannot round trip · " + String(e));
  }
}
sample.onchange = format.onchange = input.oninput = render;
get("reset").onclick = () => {
  sample.selectedIndex = 0;
  format.selectedIndex = 1;
  input.value = input.defaultValue;
  render();
};
render();
