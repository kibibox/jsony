# Releasing JSONY

Use normal Git commits for development. Install dependencies with `npm ci` on Node 26 with npm 11, Git and Chrome. Set `CHROME_PATH` to the executable outside the default macOS installation.

- **npm run build** compiles and verifies all four packages, synchronizes package documentation, checks API and wire compatibility, installs local archives in independent consumers and exercises the website in Chrome. Review generated changes before committing.
- **npm run publish** is for an owner-authorized release from clean, synchronized main. Authenticate with GitHub CLI and npm for the public registry. Keep credentials outside the checkout and answer npm authentication prompts directly.

Review the proposed version and publisher before typing the requested confirmation. Only the patch increments automatically, including from 1.0.99 to 1.0.100. Major and minor changes require an explicit owner decision. The private workspace and wire profiles keep their own versions.

The command updates manifests, exact core pins, lockfile, guides and changelog, runs the build and pushes a release commit normally. It publishes verified archives under `latest` in core, CBOR, MessagePack and BSON order. After each accepted upload it allows up to ten minutes of retry delays for registry metadata and archive propagation. Only public reads are retried. It verifies public metadata and downloaded bytes, pushes an annotated version tag and creates the GitHub release. The publisher waits for the [Pages deployment](../website/github/ACTIVATION.md) on the release commit and verifies the [live version](https://kibibox.github.io/jsony/) on the homepage, guides, benchmark header, archive instructions, llms.txt and capabilities.json. A failed deployment or stale documentation keeps the release pending. Retry from the same checkout after resolving the cause.

## Interrupted publication

Keep the checkout, release commit and private files under `.git/jsony-release`. Run `npm run publish` again from the same clean checkout. It resumes the recorded version and verifies each existing archive against npm before skipping it. A different digest, dependency or latest tag stops publication. Investigate any conflict or unexpected remote change. Never unpublish, retag or force push to retry.

If preparation fails before the release commit, inspect the working tree and staged changes before restoring the clean starting state. No npm write occurs before the release commit reaches GitHub.
