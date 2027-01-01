# JSONY development

Use English. Run `npm ci` with Git, npm and Node 24 or 26, then `npm run build`.
Core lives in packages/core. CBOR, MessagePack and BSON adapters depend on
the core and their own codec. Keep the core free of runtime dependencies.
Follow [core invariants](packages/core/AGENTS.md) for grammar, plugins, graph
identity and capability handling. Never resolve untrusted references implicitly.

Run `npm run verify`, `npm run lint` and `npm run format:check`. Use `npm test`
for focused iterations and `npm run format` to format packages. For site changes
run `npm run pages:verify` with CHROME_PATH pointing to Chrome. Use synthetic
fixtures and compare equivalent operations with `npm run benchmark:quick`.
Keep the root private and the four packages configured for public npm access.
Only `npm run publish` may publish after explicit confirmation. Follow
[the release procedure](docs/release.md). Use ordinary Git commits. Only a confirmed release stages release files.
Automatic versions increment the patch only. Major and minor changes require
the owner. Retry interrupted publication from the same checkout and commit.
See [Contributing](CONTRIBUTING.md) for generated files and review checks.

## TypeScript-only executable source

Write all executable source in strict TypeScript, including packages, tests, examples, benchmarks,
build and release tooling, documentation generation, website tooling and browser code.
Use the existing Node and TypeScript toolchain. Do not add handwritten .js, .mjs, .cjs or .jsx
files or conceal JavaScript in strings, generated directories or Linguist overrides.
Generated JavaScript belongs in ignored build output, distribution archives or disposable
consumer environments. Keep ordinary JavaScript consumers working and allow JavaScript
snippets in public documentation. Include new source in strict type checking and run
`npm run verify:typescript-source`.

## Canonical JSONY facade

JSONY is the sole primary public serialization facade. Import and use JSONY directly.
Never rename an alternative facade to JSONY on import or re-export. Use meaningful
internal implementation names. Expose unambiguous operations directly on JSONY.
Keep annotated parsing, stringification and document plugin configuration on
JSONY.document. Retain JSONYDocument exclusively for backward compatibility.
Preserve frozen static composition, precise TypeScript signatures and wire semantics.

## Canonical JSON and JSONY tokens

JSON and JSONY are indivisible tokens. Only JSON, json, JSONY and jsony are valid.
Use uppercase in PascalCase and inside compound camelCase names such as
JSONYPlugin, JSONYInput, JSONValue, normalizeJSONY, validateJSONY, toJSONY and
toJSONYAsync. Use lowercase at the start of ordinary camelCase names such as
jsonyPlugin and jsonValue and in technical origins, package names and paths.
JSONY is the runtime facade. JSONYNode is the annotated document node type.
Never mix case within a project-owned token. Preserve external API names and
wire-protocol identities. Run `npm run verify:naming` to check changes.
