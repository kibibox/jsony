// FILE: examples/indexeddb.ts
import { StorageError } from "@kibibox/jsony/storage";
export async function indexedStorage(
  name: string,
): Promise<import("@kibibox/jsony/storage").BinaryProvider & { close(): void }> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("attachments");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  function invoke(id: string, signal?: AbortSignal): Promise<Uint8Array>;
  function invoke(id: string, signal: AbortSignal | undefined, bytes: Uint8Array): Promise<string>;
  function invoke(id: string, signal?: AbortSignal, bytes?: Uint8Array) {
    return new Promise<string | Uint8Array>((resolve, reject) => {
      signal?.throwIfAborted();
      const tx = db.transaction("attachments", bytes ? "readwrite" : "readonly");
      const store = tx.objectStore("attachments");
      const request = bytes ? store.add(bytes, id) : store.get(id);
      const abort = () => {
        try {
          tx.abort();
        } catch {
          /* already committed */
        }
      };
      signal?.addEventListener("abort", abort, { once: true });
      tx.onabort = () => {
        signal?.removeEventListener("abort", abort);
        reject(tx.error ?? signal?.reason);
      };
      tx.oncomplete = () => {
        signal?.removeEventListener("abort", abort);
        if (request.result === undefined) reject(new StorageError("MISSING"));
        else resolve(request.result);
      };
    });
  }
  return {
    put: (b, s) => invoke(crypto.randomUUID(), s, b),
    get: (id, s) => invoke(id, s),
    close: () => db.close(),
  };
}
