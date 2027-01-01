// FILE: packages/msgpack/index.ts
import { binary, type BinaryOptions, type BinaryCodec } from "@kibibox/jsony/binary";
import { Packr } from "msgpackr";
export const _FILE_ = { path: "repo:///packages/msgpack/index.ts", reviewLevel: 0 } as const;
// Standard MessagePack only. Reject extension callbacks before calling the decoder.
function inspect(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 0;
  const read = (n: number) => {
    const v = n === 1 ? view.getUint8(pos) : n === 2 ? view.getUint16(pos) : view.getUint32(pos);
    pos += n;
    return v;
  };
  const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  function item(depth: number, key = false): string | number | undefined {
    if (depth > 512) throw new RangeError("depth");
    const t = read(1);
    if (t <= 127) return t;
    if ((t >= 160 && t <= 191) || (t >= 217 && t <= 219)) {
      const n = t < 192 ? t & 31 : read(1 << (t - 217));
      const s = utf8.decode(bytes.subarray(pos, pos + n));
      pos += n;
      return s;
    }
    if (t >= 204 && t <= 206) return read(1 << (t - 204));
    if (key) throw new TypeError("unsupported map key");
    if (t >= 224 || t === 192 || t === 194 || t === 195) return;
    if (t >= 196 && t <= 198) {
      const n = read(1 << (t - 196));
      pos += n;
      return;
    }
    if (t === 202 || t === 203 || t === 207 || (t >= 208 && t <= 211)) {
      pos += t === 202 ? 4 : t < 208 ? 8 : 1 << (t - 208);
      return;
    }
    if ((t >= 128 && t < 160) || (t >= 220 && t <= 223)) {
      const map = t < 144 || t >= 222;
      const n = t < 160 ? t & 15 : read(t % 2 ? 4 : 2);
      if (n > 1000000 || n > bytes.length - pos) throw new RangeError("collection size");
      const seen = map ? new Set() : undefined;
      for (let i = 0; i < n; i++) {
        if (seen) {
          const k = item(depth + 1, true);
          if (seen.has(k)) throw new TypeError("duplicate key");
          seen.add(k);
        }
        item(depth + 1);
      }
      return;
    }
    throw new TypeError("unsupported MessagePack extension");
  }
  item(0);
  if (pos !== bytes.length) throw new TypeError("invalid length");
}
function create(options: BinaryOptions = {}) {
  const codec = new Packr({
    useRecords: false,
    moreTypes: false,
    mapsAsObjects: false,
    variableMapSize: true,
    structuredClone: false,
    copyBuffers: true,
  });
  return binary(
    {
      id: "msgpack",
      pack: (x) => new Uint8Array(codec.pack(x)),
      unpack: (b) => {
        inspect(b);
        // msgpackr caches a DataView on its input. Keep that state local to this read.
        return codec.unpack(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
      },
    },
    options,
  );
}
export const MessagePack: BinaryCodec & { readonly create: typeof create } = Object.freeze({
  ...create(),
  create,
});
