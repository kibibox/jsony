// FILE: website/src/client/storage.ts
import { storage, type BinaryProvider, type BinaryHandle, type Retrieval } from "@kibibox/jsony/storage";
const get = (id: string) => document.getElementById(id)!;
const value = (id: string) => (get(id) as HTMLSelectElement).value;
const load = get("load") as HTMLButtonElement;
async function run() {
  const n = Number(value("payload")),
    threshold = Number(value("threshold")),
    mode = value("policy") as Retrieval;
  load.hidden = true;
  get("record").textContent = "";
  if (!Number.isSafeInteger(n) || n < 1 || n > 1048576 || threshold > 65536)
    throw Error("Invalid sample size or threshold");
  const bytes = Uint8Array.from({ length: n }, (_, i) => i % 251);
  const store = new Map<string, Uint8Array>();
  let puts = 0,
    gets = 0,
    received = 0;
  const provider: BinaryProvider = {
    async put(data) {
      const key = "blob-" + ++puts;
      store.set(key, data.slice());
      return key;
    },
    async get(id) {
      gets++;
      const data = store.get(id);
      if (!data) throw Error("Missing bytes");
      received += data.length;
      return data.slice();
    },
  };
  const codec = storage({ provider, threshold });
  const text = await codec.stringifyAsync({ file: bytes });
  const main = new TextEncoder().encode(text).length;
  const { file } = (await codec.parseAsync(text, mode)) as { file: Uint8Array | BinaryHandle };
  get("record").textContent = text.slice(0, 420) + (text.length > 420 ? " … (preview)" : "");
  function update(result: unknown) {
    const stored = store.size ? n : 0;
    const stats = {
      "Input bytes": n,
      "Document bytes": main,
      "Stored externally": stored,
      "Total stored": stored + main,
      Objects: store.size,
      "Provider puts": puts,
      "Provider gets": gets,
      "Retrieved bytes": received,
    };
    get("stats").replaceChildren(
      ...Object.entries(stats).map(([key, num]) => {
        const item = document.createElement("div"),
          dt = document.createElement("dt"),
          dd = document.createElement("dd");
        dt.textContent = key;
        dd.textContent = num.toLocaleString("en-US");
        item.append(dt, dd);
        return item;
      }),
    );
    const state =
      result instanceof Uint8Array
        ? result.length === n && result.every((v, i) => v === bytes[i])
          ? "Bytes verified ✓"
          : "Byte mismatch"
        : file instanceof Uint8Array || file.id !== "blob-1" || file.byteLength !== n
          ? "Invalid reference"
          : "Reference verified · no download";
    get("storageStatus").textContent = (stored ? "External · blob-1" : "Embedded") + " · " + state;
  }
  update(file);
  if (mode === "lazy" && !(file instanceof Uint8Array)) {
    load.hidden = false;
    load.onclick = async () => {
      try {
        update(await file.load());
        load.hidden = true;
      } catch (e) {
        fail(e);
      }
    };
  }
}
function fail(e: unknown) {
  get("storageStatus").textContent = String(e);
}
for (const id of ["payload", "threshold", "policy"]) get(id).onchange = () => run().catch(fail);
run().catch(fail);
