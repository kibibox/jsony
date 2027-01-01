# Contributing

Use Node 26 and npm. Run `npm ci`, `npm run build` and `npm run benchmark:quick`. Use synthetic data. Include a regression and an independent value or graph assertion for every fix. Preserve the canonical grammar and the document entry. Follow [the core maintainer rules](packages/core/AGENTS.md).

Edit the root README and SECURITY files. After building, run `node scripts/docs.ts --write` and review the generated package copies, capability list and API snapshot. Review declaration changes before accepting a snapshot update. Run `npm run benchmark:browser` with Chrome installed. See [the maintainer release procedure](docs/release.md).

## Local verification

Use npm 11 with Node 26 and Chrome for development. Set CHROME_PATH outside the default macOS location. CI also checks Node 24. Use a clean checkout and the committed lockfile. All build tools are local dev dependencies. Install Git for the temporary index tests. No service accounts or adjacent repositories are needed.

| After npm ci | Purpose |
|---|---|
| npm run build | Compile, verify, pack, test consumers and check the website in Chrome |
| npm run typecheck | Strict checks including tests |
| npm test | Workspace units, conformance, historical bytes, storage, release guards and mutation probes |
| npm run test:compact / npm run test:compatibility | Focused compact and migration checks |
| npm run test:storage / npm run test:adapters | Synthetic providers and transport checks |
| npm run verify:isolation | Check portable paths, registry dependencies and package file lists after building |
| npm run verify:boundaries | Imports, entry points and maintenance metadata |
| npm run verify:documentation / npm run verify:examples | Generated files, links and runnable examples |
| npm run verify:packaging / npm run verify:adapters | Local archives and independent offline consumers |
| npm run lint / npm run format:check | Inspect diagnostics and formatting |
| npm run verify:browser | Chrome and IndexedDB round trips with CHROME_PATH set to the executable |
| npm run benchmark:semantics | Compare restoration before interpreting timings |

Build before focused checks. Offline package checks reuse tarballs cached by npm ci and seed only third-party resolutions from the lockfile. JSONY packages always come from newly built archives. The full verify command includes build, type checks, tests, boundaries, packaging, docs, examples and adapters. Review changes to exports, declarations, wire fixtures and rejection behavior explicitly. Document compatibility and migration for any change. Use [private disclosure](SECURITY.md) for security concerns.

### Executable source

Write executable files in strict TypeScript, including examples, tests, scripts and website tooling.
Run `npm run typecheck` and `npm run verify:typescript-source` after adding files. Node 24 and 26
run the repository scripts directly with native type stripping. Keep generated JavaScript out of Git.
Published archives use compiled JavaScript and declarations. JavaScript documentation examples
remain welcome. Compatibility fixtures may preserve JavaScript syntax as test data.
Keep maintained harnesses in strict TypeScript and check them independently of execution.

Keep JSON and JSONY intact in names such as `JSONYNode`, `JSONValue` and
`toJSONY`. Use lowercase for initial camelCase tokens (`jsonyPlugin`, `jsonValue`),
paths and package names. Preserve external APIs and wire identities.
Run `npm run verify:naming` before review.

## Maintenance

Use ordinary Git commits for development. Run `npm run build` to verify the checkout.
Only the owner initiates `npm run publish`. It increments the patch only.
Major and minor changes require an owner decision. Retry interrupted publication
in the same checkout to reuse the verified archives and release commit.

## Compact main history

Run `npm run history:compact -- --dry-run` from a clean main checkout.
The printed `--apply <full-main-commit>` command rewrites origin/main and
local main as one root commit with the same tracked files. Coordinate with
other contributors before applying it. Existing clones will diverge.
Tags retain their original history. Untracked files are excluded.
The command saves the previous tip locally under `refs/backups/main/<full-main-commit>`.
Use `git branch recovered-main refs/backups/main/<full-main-commit>` to inspect it.
