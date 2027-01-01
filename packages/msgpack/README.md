<!-- FILE: packages/msgpack/README.md -->
# JSONY MessagePack

[![npm version](https://img.shields.io/npm/v/@kibibox/jsony-msgpack.svg)](https://www.npmjs.com/package/@kibibox/jsony-msgpack)
[![Verify JSONY](https://github.com/kibibox/jsony/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/kibibox/jsony/actions/workflows/check.yml)

Pronounced **JAY-suh-nee** · [Listen to JSONY](https://github.com/kibibox/jsony/blob/main/docs/sound/JSONY.mp3)

**From memory to JSON and back.**

[Website](https://kibibox.github.io/jsony/) · [Documentation](https://kibibox.github.io/jsony/docs/) · [Adapter guide](https://kibibox.github.io/jsony/docs/formats/) · [GitHub](https://github.com/kibibox/jsony) · [npm](https://www.npmjs.com/package/@kibibox/jsony-msgpack)

Install with `npm install @kibibox/jsony-msgpack`. The adapter requires the exact matching core version, which npm installs as a dependency.

[Build from source](https://github.com/kibibox/jsony#install-from-source) and install the matching 1.0.2 core and MessagePack tarballs. ESM with TypeScript declarations.

```js
import { MessagePack } from "@kibibox/jsony-msgpack";
const bytes = MessagePack.encode({ id: 2n ** 80n });
console.log(MessagePack.decode(bytes).id === 2n ** 80n); // true
```

Use create({dictionary}) for a prepared dictionary. Retain the trusted manifest. Input is limited to 16 MiB. Isolate untrusted decoding. Read [profiles and dependencies](https://github.com/kibibox/jsony/blob/main/docs/formats.md) for supported wire types and restrictions.

## License

[MIT](LICENSE)

Copyright (c) 2017–2026 Fedor Ilinykh and KibiBox LLP.
