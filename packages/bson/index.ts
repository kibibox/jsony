// FILE: packages/bson/index.ts
import { binary, type BinaryOptions, type BinaryCodec } from "@kibibox/jsony/binary";
import { Binary, serialize, deserialize } from "bson";
export const _FILE_ = { path: "repo:///packages/bson/index.ts", reviewLevel: 0 } as const;
// Validate the supported BSON subset before the driver collapses duplicate names.
function inspect(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const utf8 = new TextDecoder("utf8", { fatal: true, ignoreBOM: true });
  let pos = 0;
  function length() {
    const n = view.getInt32(pos, true);
    pos += 4;
    if (n < 0) throw new RangeError("negative length");
    return n;
  }
  function doc(depth: number, array = false) {
    const end = pos + length();
    if (depth > 512 || end > bytes.length || end < pos + 1) throw new RangeError("invalid BSON size");
    const names = new Set<string>();
    while (pos < end - 1) {
      const tag = bytes[pos++],
        zero = bytes.indexOf(0, pos);
      if (zero < pos || zero >= end) throw new TypeError("invalid BSON key");
      const k = utf8.decode(bytes.subarray(pos, zero));
      pos = zero + 1;
      if (names.has(k) || (array && k !== String(names.size)))
        throw new TypeError("duplicate or invalid BSON key");
      names.add(k);
      switch (tag) {
        case 1:
        case 9:
          pos += 8;
          break;
        case 2: {
          const n = length();
          if (!n || bytes[pos + n - 1] !== 0) throw new TypeError("invalid string");
          pos += n;
          break;
        }
        case 3:
        case 4:
          doc(depth + 1, tag === 4);
          break;
        case 5: {
          const n = length();
          if (bytes[pos++] !== 0) throw new TypeError("binary subtype");
          pos += n;
          break;
        }
        case 8:
          if (view.getUint8(pos++) > 1) throw new TypeError("boolean");
          break;
        case 10:
          break;
        case 16:
          pos += 4;
          break;
        default:
          throw new TypeError("unsupported BSON type");
      }
    }
    if (pos !== end - 1 || bytes[pos++] !== 0) throw new RangeError("BSON boundary");
  }
  doc(0);
  if (pos !== bytes.length) throw new RangeError("BSON trailing data");
}
function create(options: BinaryOptions = {}) {
  return binary(
    {
      id: "bson",
      pack: (x) => new Uint8Array(serialize(x as Record<string, unknown>, { ignoreUndefined: false })),
      unpack: (b) => {
        inspect(b);
        return deserialize(b, { promoteLongs: false, validation: { utf8: true } });
      },
      bytes: (x) => {
        if (x instanceof Binary) {
          if (x.sub_type !== 0) throw new TypeError("unsupported BSON binary subtype");
          return x.value();
        }
        return x;
      },
    },
    options,
  );
}
export const BSON: BinaryCodec & { readonly create: typeof create } = Object.freeze({ ...create(), create });
