// FILE: examples/playground.ts
import { JSONY, js4y } from "@kibibox/jsony";
import { CBOR } from "@kibibox/jsony-cbor";
const select = document.querySelector("select")!,
  input = document.querySelector("textarea")!,
  output = document.querySelector("output")!,
  main = document.querySelector("main")!;
function render() {
  main.replaceChildren();
  const index = select.selectedIndex;
  input.hidden = index !== 4;
  const customer = { name: "Alice", joined: new Date(42) },
    loop: { name: string; self?: unknown } = { name: "Loop" };
  loop.self = loop;
  try {
    const model =
      index === 4
        ? JSON.parse(input.value)
        : [
            { buyer: customer, recipient: customer },
            loop,
            { id: 1n << 80n, extra: undefined },
            new Uint8Array([4, 8, 15, 16, 23, 42]),
          ][index];
    function panel(name: string, write: () => string | Uint8Array) {
      const section = document.createElement("section"),
        title = document.createElement("h2"),
        size = document.createElement("small"),
        pre = document.createElement("pre");
      title.textContent = name;
      title.append(size);
      section.append(title, pre);
      main.append(section);
      try {
        const data = write();
        if (typeof data === "string") {
          size.textContent = new TextEncoder().encode(data).length + " bytes";
          pre.textContent = JSON.stringify(JSON.parse(data), null, 2);
        } else {
          size.textContent = data.length + " bytes";
          pre.textContent =
            Array.from(data.slice(0, 160), (v) => v.toString(16).padStart(2, "0")).join(" ") +
            (data.length > 160 ? " …" : "");
        }
      } catch (e) {
        pre.textContent = e instanceof Error ? e.message : String(e);
      }
    }
    panel("Native JSON", () => JSON.stringify(model));
    panel("Compact JSONY", () => JSONY.stringify(model));
    panel("Annotated V1", () => JSON.stringify(js4y(model)));
    panel("CBOR · hex", () => CBOR.encode(model));
    const results = [JSONY.parse(JSONY.stringify(model)), CBOR.decode(CBOR.encode(model))];
    const describe = (value: unknown) => {
      const x = value as {
        buyer: { joined: unknown };
        recipient: unknown;
        self: unknown;
        id: unknown;
        extra: unknown;
      };
      return [
        () =>
          x.buyer === x.recipient && x.buyer.joined instanceof Date
            ? "shared customer and Date"
            : "identity lost",
        () => (x.self === x ? "self-reference" : "cycle lost"),
        () => typeof x.id + " and " + typeof x.extra,
        () => x.constructor.name + " [" + x + "]",
        () => JSON.stringify(x).slice(0, 180),
      ][index]!();
    };
    output.textContent =
      "Compact restored " + describe(results[0]) + "   ·   CBOR restored " + describe(results[1]);
  } catch (e) {
    output.textContent = e instanceof Error ? e.message : String(e);
  }
}
select.onchange = input.oninput = render;
render();
