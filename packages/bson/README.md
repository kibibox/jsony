<!-- FILE: packages/bson/README.md -->
# JSONY BSON

[![npm version](https://img.shields.io/npm/v/@kibibox/jsony-bson.svg)](https://www.npmjs.com/package/@kibibox/jsony-bson)
[![Verify JSONY](https://github.com/kibibox/jsony/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/kibibox/jsony/actions/workflows/check.yml)

Pronounced **JAY-suh-nee** · [Listen to JSONY](https://github.com/kibibox/jsony/blob/main/docs/sound/JSONY.mp3)

**From memory to JSON and back.**

[Website](https://kibibox.github.io/jsony/) · [Documentation](https://kibibox.github.io/jsony/docs/) · [Adapter guide](https://kibibox.github.io/jsony/docs/formats/) · [GitHub](https://github.com/kibibox/jsony) · [npm](https://www.npmjs.com/package/@kibibox/jsony-bson)

Install with `npm install @kibibox/jsony-bson`. The adapter requires the exact matching core version, which npm installs as a dependency.

[Build from source](https://github.com/kibibox/jsony#install-from-source) and install the matching 1.0.1 core and BSON tarballs. ESM with TypeScript declarations.

```js
import { BSON } from "@kibibox/jsony-bson";
const bytes = BSON.encode({ id: 2n ** 80n });
console.log(BSON.decode(bytes).id === 2n ** 80n); // true
```

Use create({dictionary}) for a prepared dictionary. Retain the trusted manifest. Input is limited to 16 MiB. Isolate untrusted decoding. Read [profiles and dependencies](https://github.com/kibibox/jsony/blob/main/docs/formats.md) for supported wire types and restrictions.

## License

[MIT](LICENSE)

Copyright (c) 2017–2026 Fedor Ilinykh and KibiBox LLP.
