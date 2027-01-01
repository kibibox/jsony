<!-- FILE: packages/core/README.md -->
# JSONY

[![npm version](https://img.shields.io/npm/v/@kibibox/jsony.svg)](https://www.npmjs.com/package/@kibibox/jsony)
[![Verify JSONY](https://github.com/kibibox/jsony/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/kibibox/jsony/actions/workflows/check.yml)

From memory to JSON and back.

[Website](https://kibibox.github.io/jsony/) · [Documentation](https://kibibox.github.io/jsony/docs/) · [Playground](https://kibibox.github.io/jsony/playground/) · [npm](https://www.npmjs.com/package/@kibibox/jsony) · [GitHub](https://github.com/kibibox/jsony)

JSONY is a TypeScript-first serialization library that preserves rich JavaScript values, shared object identity, circular references and binary data. It builds on JSON with an annotated document model, optional binary transports and asynchronous storage for large attachments.

Pronounced **JAY-suh-nee** · [Listen to JSONY](https://github.com/kibibox/jsony/blob/main/docs/sound/JSONY.mp3)

## First round trip (JavaScript)

```js
import { JSONY } from "@kibibox/jsony";

const shared = { created: new Date(42) };
const value = { id: 123n, first: shared, second: shared };
const restored = JSONY.parse(JSONY.stringify(value));

console.log(restored.first.created instanceof Date); // true
console.log(restored.first.created.getTime() === 42); // true
console.log(restored.id === 123n); // true
console.log(restored.first === restored.second); // true
```

A shared object stays shared after the round trip. A circular reference works the same way.

```js
import { JSONY } from "@kibibox/jsony";

const node = { name: "root" };
node.self = node;
const copy = JSONY.parse(JSONY.stringify(node));
console.log(copy.self === copy); // true
```

Use `JSONY.enrich(value)` to inspect an annotated document. Serialize it with `JSONY.document.stringify(document)` and read it with `JSONY.document.parse(text)`. The [API reference](docs/api.md) covers conversion, asynchronous operations and configuration.

In TypeScript, use `JSONYNode` for the annotated document.

```ts
import { JSONY, type JSONYNode } from "@kibibox/jsony";

const value = { created: new Date(42) };
const text = JSONY.stringify(value);
const restored = JSONY.parse(text);

const document: JSONYNode = JSONY.enrich(value);
const annotated = JSONY.document.stringify(document);
const parsed: JSONYNode = JSONY.document.parse(annotated);
```

## Install from npm

Install the core package or choose a binary adapter.

```sh
npm install @kibibox/jsony
```

Each optional adapter depends on the matching core version. Install only the transports you use.

```sh
npm install @kibibox/jsony-cbor
npm install @kibibox/jsony-msgpack
npm install @kibibox/jsony-bson
```

## Install from source

Build local archives to test a checkout or use JSONY without a registry installation.

Use Git, Chrome, Node.js 24 or 26 and npm. Set CHROME_PATH to the Chrome executable outside the default macOS location. Clone the repository and build all four packages.

```sh
git clone https://github.com/kibibox/jsony.git
cd jsony
npm ci
npm run build
```

From the repository root, save the absolute archive paths in the same shell.

```sh
archives="$PWD/.dev-artifacts/packages"
core="$archives/kibibox-jsony-1.0.1.tgz"
```

Change to your application's directory, where its package.json lives. Choose **one** command below. Each adapter requires the matching core archive in the same installation.

```sh
# Core only
npm install "$core"

# Core with CBOR
npm install "$core" "$archives/kibibox-jsony-cbor-1.0.1.tgz"

# Core with MessagePack
npm install "$core" "$archives/kibibox-jsony-msgpack-1.0.1.tgz"

# Core with BSON
npm install "$core" "$archives/kibibox-jsony-bson-1.0.1.tgz"
```

Keep the archives accessible for future installs. Run the JavaScript example above in a file ending in `.mjs`.

## Why JSONY?

Native JSON is a good choice for ordinary trees. A Date normally becomes a string. A BigInt or cycle can stop serialization. Object properties holding undefined disappear. Sharing one object between two properties normally produces two independent objects on the receiving side.

JSONY records the information needed to restore those values, including Map entries, Set members and binary types. A known schema can be faster when only a few fields need conversion. Use JSONY when the same code needs to handle several shapes and preserve their relationships.

## Ordinary JSON stays ordinary

```js
import { JSONY } from "@kibibox/jsony";
const item = { name: "Coffee", price: 4.5, active: true };
console.log(JSONY.stringify(item) === JSON.stringify(item)); // true
```

Text parity applies to supported ordinary trees with the same key order and no reserved fields. Signed zero, repeated objects and richer values can require extra information.

Add `when: new Date(42)` and only that field needs a type record.

```json
{"name":"Coffee","price":4.5,"active":true,"when":{"$m":{"type":"object","plugin":"jsony:js:Date:1"},"milliseconds":42}}
```

Use encode and decode with JSON columns. Use stringify and parse for text. Restoration returns unknown in TypeScript. Validate your application schema before use. For example, narrow a single field in strict TypeScript.

```ts
import { JSONY } from "@kibibox/jsony";
const item: unknown = JSONY.parse('{"name":"Coffee"}');
if (item && typeof item === "object" && "name" in item && typeof item.name === "string") {
  console.log(item.name.toUpperCase());
}
```

## Store large attachments separately

This complete example uses a Map as application storage. The small value stays in the text. The large one exceeds the 8 KiB threshold. The receiver can inspect the reference, load it on demand or retrieve everything immediately.

```js
import { storage } from "@kibibox/jsony/storage";

const objects = new Map();
const provider = {
  async put(bytes) {
    const id = String(objects.size + 1);
    objects.set(id, bytes.slice());
    return id;
  },
  async get(id) {
    if (!objects.has(id)) throw Error("Missing object");
    return objects.get(id);
  }
};
const j = storage({ provider, threshold: 8192 });
const small = Uint8Array.of(1, 2);
const large = new Uint8Array(8193).fill(42);
const text = await j.stringifyAsync({ small, large });
console.log(text);
console.log(new TextEncoder().encode(text).length, objects.get("1").length);
const catalog = await j.parseAsync(text, "reference");
if (catalog.large.id !== "1") throw Error("Unexpected reference");
const pending = await j.parseAsync(text, "lazy");
const loaded = await pending.large.load();
const complete = await j.parseAsync(text);
for (const bytes of [loaded, complete.large]) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== large.length ||
      !bytes.every((v, i) => v === large[i])) throw Error("Byte mismatch");
}
```

The example prints a 294-byte UTF-8 document and stores another 8,193 bytes. The `large` field contains this value.

```json
{"$m":{"type":"object","plugin":"jsony:external:1","binary":{"kind":"Uint8Array","byteLength":8193,"id":"1"}}}
```

```mermaid
flowchart TD
    A["Async serialization"] --> B{"Above threshold?"}
    B -->|No| C["Embedded bytes"]
    B -->|Yes| D["Provider stores bytes"]
    D --> E["Stable ID"]
    C --> F["Document"]
    E --> F
    F --> G{"Async restoration"}
    G -->|Eager| H["Download now"]
    G -->|Reference| I["Inspect metadata"]
    G -->|Lazy| J["Call load later"]
```

Only async operations contact a provider. Use the same authorized namespace on both sides. Your application owns retention and cleanup. Read the [storage guide](https://github.com/kibibox/jsony/blob/main/docs/external-binary-storage.md) for filesystem, SHA-256, IndexedDB and S3 examples, view isolation, limits and recovery.

## Choose a transport

| Use case | Import | Trade-off |
|---|---|---|
| Ordinary trees | Native JSON | Small integration and fast text conversion |
| Inspectable data, graphs and text | JSONY from @kibibox/jsony | Zero runtime dependencies |
| Annotated editing | JSONY.document from @kibibox/jsony | Retains authored metadata |
| Portable binary snapshots | CBOR from @kibibox/jsony-cbor | Standard bignums, byte strings and sequences |
| Compact independent messages | MessagePack from @kibibox/jsony-msgpack | Integer map keys, explicit graph records |
| BSON document interchange | BSON from @kibibox/jsony-bson | String keys and root conventions |
| Repeated long field names | Property dictionary | Share and verify a manifest |
| Metadata-first access | Async storage | Extra persistence and authorized retrieval |

```mermaid
flowchart TD
    A["JavaScript memory model"] --> B["JSONY"]
    B --> C["Compact transport values"]
    C --> D["JSON"]
    C --> E["CBOR"]
    C --> F["MessagePack"]
    C --> G["BSON"]
    D --> H["JSONY restoration"]
    E --> H
    F --> H
    G --> H
    H --> I["Restored memory model"]
```

Each adapter supplies encode and decode. Independent binary readers see ordinary values plus maps for JSONY-specific meanings. Use matching readers for graphs, custom types and dictionaries.

```js
import { CBOR } from "@kibibox/jsony-cbor";
const bytes = CBOR.encode({ id: 2n ** 100n, data: new Uint8Array([42]) });
console.log(CBOR.decode(bytes).data[0]); // 42
```

## Share long property names

A dictionary replaces known field names with short identifiers. Unknown names stay literal. Application strings are unchanged.

```js
import { dictionary } from "@kibibox/jsony/dictionary";
import { MessagePack } from "@kibibox/jsony-msgpack";

const d = await dictionary(["customerIdentifier", "deliveryAddress"]);
const codec = MessagePack.create({ dictionary: d });
const bytes = codec.encode({ customerIdentifier: 42, active: true });
console.log(codec.decode(bytes).customerIdentifier); // 42
```

```mermaid
flowchart TD
    A["Original field names"] --> C["Compact identifiers"]
    B["Shared dictionary"] --> C
    C --> D["Binary record"]
    D --> E["Resolve fingerprint"]
    B --> E
    E --> F["Restored field names"]
```

Keep the manifest. A missing dictionary raises JSONY_DICTIONARY_NOT_FOUND. Obtain a trusted manifest in your application, verify it with importDictionary and retry through a registry. JSONY never downloads dictionaries. A disposable cache can be rebuilt instead. See [dictionary design](https://github.com/kibibox/jsony/blob/main/docs/dictionaries.md) and the [file and SQLite example](https://github.com/kibibox/jsony/blob/main/examples/dictionaries.ts).

## Measurements

Use native JSON for ordinary records when you can. Restoring dates, graph identity and embedded bytes costs extra work. Compare codecs that restore the same values and relationships. Run `npm run benchmark:quick` after building, or see the [benchmark methodology](https://github.com/kibibox/jsony/blob/main/docs/benchmarks.md) for historical results and limitations.

## Configuration and safety

```js
import { JSONY, withJSONYMeta } from "@kibibox/jsony";
const codec = JSONY.create({ keys: { meta: "__m", value: "__v", array: "__a" } });
console.log(codec.decode(codec.encode({ $gt: 42n })).$gt === 42n); // true
const price = codec.compact(withJSONYMeta(4.5, { currency: "USD" }));
console.log(codec.annotate(price).$m.currency === "USD"); // true
```

The default reserves dollar-prefixed keys. Match notation and trusted plugin sets at both ends. Supported types include undefined, bigint, special numbers, Date, Map, Set, URL, RegExp, supported errors and fixed-size binary views. Embedded partial views require an explicit full-backing policy or a copy. Sparse arrays, functions, getters and unregistered classes are unsupported. Annotated V1 retains its original grammar.

## Runtime and further reading

JSONY supports Node.js 24 and 26. Browser verification covers Chrome 159 with IndexedDB only. All packages are ESM. The same imports work with a browser bundler. Dictionary preparation needs Web Crypto in a secure context. Run `npm run playground` for a local interactive example.

Start with [compact JSON](https://github.com/kibibox/jsony/blob/main/docs/compact-format.md), [annotated V1](https://github.com/kibibox/jsony/blob/main/docs/annotated-format.md), [notation](https://github.com/kibibox/jsony/blob/main/docs/configuration.md), [plugins](https://github.com/kibibox/jsony/blob/main/packages/core/docs/plugins.md) and [migration](https://github.com/kibibox/jsony/blob/main/docs/compatibility.md). See [API](docs/api.md), [AI guide](docs/ai-integration.md), [binary profiles](https://github.com/kibibox/jsony/blob/main/docs/formats.md), [security](SECURITY.md) and [contributing](https://github.com/kibibox/jsony/blob/main/CONTRIBUTING.md). See the [changelog](https://github.com/kibibox/jsony/blob/main/CHANGELOG.md).

## Contributing

Run `npm run verify` before submitting a change. Include a small runnable example and a regression test. See [Contributing](https://github.com/kibibox/jsony/blob/main/CONTRIBUTING.md) for the full workflow.

## History

**Born in 2017. Reborn as open source.**

Fedor Ilinykh began JSONY in 2017 to explore how JavaScript values could survive a round trip through JSON. Over nine years, the project evolved through several implementations, serialization models and architectures.

The current TypeScript library brings that work together for open-source development. [KibiBox LLP](https://kibibox.com) maintains JSONY today.

## License

JSONY is available under the [MIT License](LICENSE).

Copyright (c) 2017–2026 Fedor Ilinykh and KibiBox LLP.
