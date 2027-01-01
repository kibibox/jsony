# JSONY documentation site

The static preview teaches value restoration, graph relationships, transports and attachment storage. It has no production server. Work from the repository root with Node 26, npm 11 and a local Chrome installation. Set CHROME_PATH to the executable outside the default macOS location.

## Local review

Run `npm ci` once per clean checkout. Then run `npm run pages:dev` and visit http://127.0.0.1:4173/jsony/. The server binds to loopback. It builds the packages once and rebuilds site sources and documentation on changes. Refresh after the terminal reports success. Restart after changing package code or the preview server configuration. Stop with Control-C.

| Command | Effect |
| --- | --- |
| npm run pages:build | Compile all four workspaces, emit the static site and check its inventory |
| npm run pages:preview | Serve the last build with no watcher |
| npm run pages:check-links | Recheck output, including fragments and search destinations |
| npm run pages:test | After package build, typecheck clients, rebuild across mounts, compare digests and drive headless Chrome |
| npm run pages:verify | Clean site build, canonical documentation checks, website tests and final validation |
| npm run pages:clean | Remove only .dev-artifacts/website |

Choose another port with `PORT=4190 npm run pages:dev`. Select a different mount with `PAGES_BASE=/preview/projects/jsony/ npm run pages:dev`. Use the same value for build, checks and preview. The base begins and ends in a slash, with ASCII letters, digits, underscores and hyphens in segments. Use / for a root mount. A future custom domain requires reviewing origin and base in src/build/config.ts, sitemap, domain control and the host settings together. No custom domain is configured.

## Authoring

- src/build/config.ts defines the site identity, navigation, approved files, routes and default publication state. The version comes from packages/core/package.json and attribution from LICENSE. Change release metadata only through a separate release review.
- src/build/content.ts selects approved sections and converts Markdown with Marked. Add a row to routes with a trailing slash, unique title, reviewed repository-relative source, group and description. Set the group to participate in the reading order. Register additional primary items in nav. Keep local links relative to the actual source file. Registered destinations become site links. Other approved source links resolve on GitHub. Review every link and exclude operational reports. Raw HTML and automatic Markdown image loading are disabled.
- src/content contains editorial pages. Edit the canonical documents for detailed contracts. The build derives examples from README and examples/run.ts. With package approval, follow CONTRIBUTING.md for package copy and snapshot updates. Verify with npm run verify:documentation. Never hand-edit generated capability data.
- src/build/components.ts supplies the shell, static example and accessible controls. src/site.css controls both themes. Add labeled diagram data to figures in content.ts with an explanatory caption. Dynamic edges belong in src/client/lab.ts. Add fixtures as bounded factories, update verification and add a regression to tests/run.ts. Run trusted examples in repository verification. Never evaluate editor strings.
- src/client/site.ts loads the local heading index on search intent. Headings and visible prose supply terms automatically. Update ranking there and rerun keyboard tests. Anchors derive from headings. Review renamed fragments before release.
- src/build/build.ts compiles client code via esbuild. Browser code uses strict TypeScript. Build-time Markdown, highlighting and HTML checks use root dev dependencies only. The website build disables the optional msgpackr structure compiler in memory for CSP compatibility and requires a review if its guard changes. Preserve third-party terms in notices.txt. No package export or runtime dependency belongs to the website.
- src/build/check.ts restricts output names, directories, digests, links and private content. Extend the explicit allowlist and synthetic rejection tests together. Never include the repository, the parent artifact folder, tests, sources, maps or evidence in a deployment. Build in isolation before uploading only .dev-artifacts/website.
- tests/run.ts supports optional JSONY_EVIDENCE pointing to an existing private directory outside the repository. The tests replace generated output, so stop preview before verification. Run npm run verify independently for production regressions. Browser tests use an ephemeral Chrome profile and loopback server.

## Publication and recovery

Follow [the deployment checklist](github/ACTIVATION.md). The default public-source state includes conditional npm instructions and local installation. Set JSONY_PAGES_STATE to stable only after registry verification. The workflow runs on public main pushes and accepts manual dispatch after npm publication.

For missing assets, verify the mount and rebuild before starting preview. For a busy port use PORT. If Chrome is missing set CHROME_PATH. For an unexpected artifact identify its origin before cleaning and rebuilding. A stale docs check requires reviewing upstream source and generated package documentation. Avoid bypassing verification. If a production change fails, disable the publication variable and use the last reviewed source through a new authorized build. No generated history or deployment branch is required.

## Pronunciation

The site fingerprints the approved `docs/sound/JSONY.mp3` recording. The README links to that same file. Keep the WAV master outside the artifact. A recording change requires approval and an updated SHA-256 in `src/build/check.ts`. Run `npm run pages:verify` to check the rendered controls, playback and rejection of substituted audio.
