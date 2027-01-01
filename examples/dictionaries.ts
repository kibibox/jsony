// FILE: examples/dictionaries.ts
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { CBOR } from "@kibibox/jsony-cbor";
import { MessagePack } from "@kibibox/jsony-msgpack";
import { BSON } from "@kibibox/jsony-bson";
import { dictionary, dictionaries, importDictionary, DictionaryError } from "@kibibox/jsony/dictionary";
const root = mkdtempSync(tmpdir() + "/jsony-");
const file = root + "/manifest.json";
const db = new DatabaseSync(root + "/cache.sqlite");
try {
  const d = await dictionary(["name", "description", "required", "updatedAt"], 1);
  writeFileSync(file, JSON.stringify(d.manifest()));
  const trusted = await importDictionary(JSON.parse(readFileSync(file, "utf8")));
  const records = [
    { name: "Coffee", description: "Beans", required: true },
    { name: "Tea", description: "Leaves", required: false },
  ];
  writeFileSync(root + "/source.json", JSON.stringify(records));
  db.exec(
    "create table cache(id integer primary key,body blob not null);create table generation(codec text,fingerprint text)",
  );
  for (const adapter of [CBOR, MessagePack, BSON]) {
    const portable = adapter.create({ dictionary: d }),
      path = root + "/" + adapter.id;
    writeFileSync(path, portable.encode(records));
    const bytes = readFileSync(path);
    try {
      adapter.decode(bytes);
      assert.fail("Missing dictionary");
    } catch (e) {
      if (!(e instanceof DictionaryError) || e.code !== "JSONY_DICTIONARY_NOT_FOUND") throw e;
      assert.equal(e.fingerprint, trusted.fingerprint);
      const reader = adapter.create({ registry: dictionaries([trusted]) });
      assert.deepEqual(reader.decode(bytes), records);
    }
    const writer = adapter.create({ dictionary: d, external: d.fingerprint });
    function rebuild() {
      db.exec("begin;delete from cache;delete from generation");
      try {
        db.prepare("insert into generation values(?,?)").run(adapter.id, d.fingerprint);
        const put = db.prepare("insert into cache values(?,?)");
        JSON.parse(readFileSync(root + "/source.json", "utf8")).forEach((row: unknown, i: number) =>
          put.run(i, writer.encode(row)),
        );
        db.exec("commit");
      } catch (error) {
        db.exec("rollback");
        throw error;
      }
    }
    rebuild();
    db.exec("delete from cache");
    rebuild();
    const gen = db.prepare("select * from generation").get();
    assert(gen && typeof gen.fingerprint === "string");
    assert.equal(gen.codec, adapter.id);
    const reader = adapter.create({ dictionary: trusted, external: gen.fingerprint });
    const restored = db
      .prepare("select * from cache order by id")
      .all()
      .map((row) => {
        assert(row.body instanceof Uint8Array);
        return reader.decode(row.body);
      });
    assert.deepEqual(restored, records);
    console.log(adapter.id, {
      ordinary: adapter.encode(records).length,
      portable: bytes.length,
      external: writer.encode(records).length,
    });
  }
} finally {
  db.close();
  rmSync(root, { recursive: true, force: true });
}
