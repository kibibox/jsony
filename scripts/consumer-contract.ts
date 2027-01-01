// FILE: scripts/consumer-contract.ts

import { JSONY as native } from "@kibibox/jsony/native";
import { JSONY, JSONYDocument, type JSONYNode } from "@kibibox/jsony";
import { binary } from "@kibibox/jsony/binary";
import { dictionary } from "@kibibox/jsony/dictionary";
import {
  storage,
  StorageError,
  type BinaryProvider,
  type BinaryHandle,
  type BinaryReference,
  type BinaryValue,
  type StorageOptions,
  type StorageCode,
  type Retrieval,
} from "@kibibox/jsony/storage";
const provider: BinaryProvider = {
  async put() {
    return "1";
  },
  async get() {
    return new Uint8Array(1);
  },
};
const options: StorageOptions = { provider, policy: "external" };
const mode: Retrieval = "lazy";
const s = storage(options);
const data: unknown = await s.parseAsync(await s.stringifyAsync(new Uint8Array(1)), mode);
const code: StorageCode = new StorageError("MISSING").code;
function isHandle(x: unknown): x is BinaryHandle {
  return (
    !!x && typeof x === "object" && "load" in x && typeof x.load === "function" && "id" in x && x.id === "1"
  );
}
if (!isHandle(data)) throw Error();
const ref: BinaryReference = data;
const bytes: BinaryValue = await data.load();
if (bytes.byteLength !== ref.byteLength || code !== "MISSING" || typeof binary !== "function") throw Error();
const text = native.stringify(new Date(42));
JSONYDocument.parse(text);
if (JSONY.document !== JSONYDocument) throw Error("Document facade identity");
const value = { created: new Date(42) };
const compact = JSONY.stringify(value);
const restored = JSONY.parse(compact);
if (
  !restored ||
  typeof restored !== "object" ||
  !("created" in restored) ||
  !(restored.created instanceof Date) ||
  restored.created.getTime() !== 42
)
  throw Error("Compact date");
const document: JSONYNode = JSONY.enrich(value);
const serialized: string = JSONY.document.stringify(document);
const parsed: JSONYNode = JSONY.document.parse(serialized);
const pending: Promise<typeof parsed> = JSONY.asyncEnrich(parsed);
const plugins: readonly import("@kibibox/jsony").JSONYSystemPlugin[] = JSONY.document.defaultPlugins;
if (JSONY.document.stringify(await pending) !== serialized || plugins.length !== 43) throw Error();

if (!(native.parse(text) instanceof Date) || JSONY.stringify({ x: 1 }) !== JSON.stringify({ x: 1 }))
  throw Error();
await dictionary(["file"]);
const shape = JSON.parse(serialized);
if (shape.created.milliseconds.$v !== 42 || JSONY.document.stringify(parsed) !== serialized)
  throw Error("Annotated date");
const plain: import("@kibibox/jsony").JSONValue = JSONY.plain(42);
const simple: string = JSONY.simplify(42);
const asyncText: Promise<string> = JSONY.asyncStringify(42);
if (plain !== 42 || simple !== "42" || (await asyncText) !== JSONY.document.stringify(42))
  throw Error("Document methods");
