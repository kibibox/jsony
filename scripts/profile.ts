// FILE: scripts/profile.ts
import { JSONY as J } from "@kibibox/jsony";
import { JSONY as A } from "@kibibox/jsony/native";
import { dictionary } from "@kibibox/jsony/dictionary";
import { CBOR } from "@kibibox/jsony-cbor";
import { MessagePack } from "@kibibox/jsony-msgpack";
import { BSON } from "@kibibox/jsony-bson";
const rows = Array.from({ length: 1000 }, (_, id) => ({ id, title: "Item " + id, active: id % 2 === 0 }));
const d = await dictionary(Object.keys(rows[0]!));
const rich = rows.slice(0, 100).map((r) => ({ ...r, when: new Date(r.id) }));
const time = async (name: string, f: () => unknown, n: number) => {
  for (let i = 0; i < 4; i++) await f();
  global.gc!();
  const before = process.memoryUsage();
  const t = performance.now();
  for (let i = 0; i < n; i++) await f();
  const ms = (performance.now() - t) / n;
  const after = process.memoryUsage();
  global.gc!();
  console.log(
    JSON.stringify({
      name,
      ms,
      before,
      after,
      retained: process.memoryUsage(),
      peak: process.resourceUsage().maxRSS,
    }),
  );
};
for (const [name, c] of Object.entries({ J, A, CBOR, MessagePack, BSON })) {
  const codec = "id" in c ? c : null;
  const round = "id" in c ? (x: unknown) => c.decode(c.encode(x)) : (x: unknown) => c.parse(c.stringify(x));
  await time(name, () => round(rows), name === "A" ? 10 : 100);
  await time(name + "rich", () => round(rich), 20);
  if (codec) {
    const b = codec.create({ dictionary: d });
    await time(name + "dict", () => b.decode(b.encode(rows)), 30);
  }
}
await time("async", () => J.asyncEncode(rich), 20);
