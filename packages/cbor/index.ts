// FILE: packages/cbor/index.ts
import { binary, type BinaryOptions, type BinaryCodec } from "@kibibox/jsony/binary";
import { encode, decode, decodeFirst, Tagged } from "cborg";
export const _FILE_ = { path: "repo:///packages/cbor/index.ts", reviewLevel: 0 } as const;
function bigintTag(negative: boolean) {
  return (read: () => unknown) => {
    const data = read();
    if (!(data instanceof Uint8Array) || data.length > 65536) throw new TypeError("invalid bignum");
    const n = BigInt(`0x${Array.from(data, (b) => b.toString(16).padStart(2, "0")).join("") || "0"}`);
    return negative ? -1n - n : n;
  };
}
const strict = {
  rejectDuplicateMapKeys: true,
  rejectInvalidUtf8: true,
  allowIndefinite: false,
  tags: { 2: bigintTag(false), 3: bigintTag(true) },
};
function integer(n: bigint) {
  let hex = (n < 0n ? -1n - n : n).toString(16);
  if (hex.length > 131072) throw new RangeError("bignum limit");
  if (hex.length % 2) hex = `0${hex}`;
  return new Tagged(
    n < 0n ? 3 : 2,
    Uint8Array.from(hex.match(/../g) ?? [], (s) => Number.parseInt(s, 16)),
  );
}

export interface SequenceCodec extends BinaryCodec {
  sequence(bytes: Uint8Array): Generator<unknown>;
}
function create(options: BinaryOptions = {}): SequenceCodec {
  const profile = { ...strict, useMaps: true };
  const codec = binary(
    {
      id: "cbor",
      integer,
      pack: (x) => encode(x, { mapSorter: () => 0, float64: true }),
      unpack: (b) => decode(b, profile),
    },
    options,
  );
  const max = options.limits?.bytes ?? 16777216;
  return Object.freeze({
    ...codec,
    *sequence(bytes: Uint8Array): Generator<unknown> {
      if (!(bytes instanceof Uint8Array) || bytes.length > max) throw new RangeError("sequence size");
      while (bytes.length) {
        const [, rest] = decodeFirst(bytes, profile);
        yield codec.decode(bytes.subarray(0, bytes.length - rest.length));
        bytes = rest;
      }
    },
  });
}
export const CBOR: SequenceCodec & { readonly create: typeof create } = Object.freeze({
  ...create(),
  create,
});
