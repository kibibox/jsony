// FILE: examples/providers.ts
import { StorageError } from "@kibibox/jsony/storage";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile, readFile, link, unlink } from "node:fs/promises";
import { join } from "node:path";
export function digest(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex");
}
function key(id: string) {
  if (!/^[0-9a-f]{64}$/.test(id)) throw new StorageError("INVALID_REFERENCE");
  return id;
}
function verify(id: string, bytes: Uint8Array | undefined) {
  if (!bytes) throw new StorageError("MISSING");
  if (digest(bytes) !== id) throw new StorageError("INTEGRITY");
  return bytes;
}
export function memory(addressed = false) {
  const objects = new Map<string, Uint8Array>();
  let hits = 0,
    puts = 0;
  return {
    objects,
    get hits() {
      return hits;
    },
    get puts() {
      return puts;
    },
    async put(bytes: Uint8Array, signal?: AbortSignal) {
      signal?.throwIfAborted();
      const id = addressed ? digest(bytes) : String(++puts);
      if (addressed) puts++;
      if (!objects.has(id)) objects.set(id, bytes.slice());
      else verify(id, objects.get(id));
      return id;
    },
    async get(id: string, signal?: AbortSignal) {
      signal?.throwIfAborted();
      hits++;
      const bytes = objects.get(id);
      if (!bytes) throw new StorageError("MISSING");
      return addressed ? verify(id, bytes) : bytes;
    },
  };
}
// The application owns a private directory. Publish a complete file with an
// exclusive hard link, so concurrent writers never replace an existing object.
export async function filesystem(directory: string) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  async function get(id: string, signal?: AbortSignal) {
    try {
      return verify(id, await readFile(join(directory, key(id)), { signal }));
    } catch (e) {
      if (e instanceof Error && "code" in e && e.code === "ENOENT") throw new StorageError("MISSING");
      throw e;
    }
  }
  return {
    get,
    async put(bytes: Uint8Array, signal?: AbortSignal) {
      const id = digest(bytes),
        tmp = join(directory, randomUUID());
      try {
        await writeFile(tmp, bytes, { flag: "wx", mode: 0o600, signal });
        signal?.throwIfAborted();
        try {
          await link(tmp, join(directory, id));
        } catch (e) {
          if (!(e instanceof Error && "code" in e && e.code === "EEXIST")) throw e;
          await get(id, signal);
        }
        return id;
      } finally {
        await unlink(tmp).catch((e) => {
          if (e.code !== "ENOENT") throw e;
        });
      }
    },
  };
}
// Inject an application-configured AWS SDK v3 client and command constructors.
export interface ObjectInput {
  Bucket: string;
  Key: string;
  Body?: Uint8Array;
}
type Commands<C> = Record<"PutObjectCommand" | "GetObjectCommand", new (input: ObjectInput) => C>;
export function s3<C>(
  client: {
    send(
      command: C,
      options: { abortSignal: AbortSignal | undefined },
    ): Promise<{ Body?: { transformToByteArray(): Promise<Uint8Array> } } | void>;
  },
  { PutObjectCommand, GetObjectCommand }: Commands<C>,
  Bucket: string,
  prefix: string,
) {
  const object = (id: string) => ({ Bucket, Key: prefix + "/" + key(id) });
  return {
    async put(bytes: Uint8Array, abortSignal?: AbortSignal) {
      const id = digest(bytes);
      await client.send(new PutObjectCommand({ ...object(id), Body: bytes }), { abortSignal });
      return id;
    },
    async get(id: string, abortSignal?: AbortSignal) {
      try {
        const res = await client.send(new GetObjectCommand(object(id)), { abortSignal });
        return verify(id, await res?.Body?.transformToByteArray());
      } catch (e) {
        if (
          (e as { name?: string })?.name === "NoSuchKey" ||
          (e as { $metadata?: { httpStatusCode: number } })?.$metadata?.httpStatusCode === 404
        )
          throw new StorageError("MISSING");
        throw e;
      }
    },
  };
}
