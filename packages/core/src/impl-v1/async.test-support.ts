// FILE: packages/core/src/impl-v1/async.test-support.ts
import assert from "node:assert/strict";
import test from "node:test";
import { JSONY, type JSONYObject, json4y, y4js } from "../index.ts";
export function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
export function asyncTypeCorpus(
  name: string,
  make: () => unknown | Promise<unknown>,
  verify: (value: any) => void | Promise<void>,
) {
  test(`${name} async native policy`, async () => verify(y4js(await JSONY.asyncEnrich(await make()))));
  test(`${name} canonical text materialization`, async () =>
    verify(y4js(JSON.parse(await JSONY.asyncStringify(await make())))));
  test(`${name} nested alongside JSON`, async () => {
    const x = await make();
    const r = y4js(await JSONY.asyncEnrich({ before: 1, x, after: "z" })) as any;
    assert.equal(r.before, 1);
    assert.equal(r.after, "z");
    await verify(r.x);
  });
  test(`[adversarial] ${name} sync never materializes`, async () => {
    const x = await make();
    assert.throws(() => JSONY.enrich(x));
  });
  for (const shape of ["diamond", "array-self", "map-cycle", "promise-alias", "parent-promise"])
    test(`[graph] ${name} ${shape}`, async () => {
      const x = await make();
      let root: any;
      if (shape === "diamond") root = { left: x, right: x };
      else if (shape === "array-self") {
        root = [x, x];
        root.push(root);
      } else if (shape === "map-cycle") {
        root = new Map();
        root.set(x, x);
        root.set("self", root);
      } else if (shape === "promise-alias") root = { x, p: Promise.resolve(x) };
      else {
        root = { x, again: x };
        root.parent = Promise.resolve(root);
      }
      const r: any = y4js(await JSONY.asyncEnrich(root));
      if (shape === "diamond") {
        assert.equal(r.left, r.right);
        await verify(r.left);
      } else if (shape === "array-self") {
        assert.equal(r[0], r[1]);
        assert.equal(r[2], r);
        await verify(r[0]);
      } else if (shape === "map-cycle") {
        const key = [...r.keys()][0];
        assert.equal(r.get(key), key);
        assert.equal(r.get("self"), r);
        await verify(key);
      } else if (shape === "promise-alias") {
        assert.equal(r.x, r.p);
        await verify(r.x);
      } else {
        assert.equal(r.x, r.again);
        assert.equal(r.parent, r);
        await verify(r.x);
      }
    });
  test(`[adversarial] ${name} empty plugin replacement`, async () => {
    const x = await make();
    try {
      JSONY.document.applyPlugins([]);
      await assert.rejects(JSONY.asyncEnrich(x));
    } finally {
      JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
    }
  });
  for (const kind of ["sync", "async"])
    test(`[adversarial] ${name} ${kind} claimant collision`, async () => {
      const x = await make();
      const accepts = (v: unknown) => v === x;
      const plugin =
        kind === "sync"
          ? { name: "collision", accepts, toJSONY: () => json4y(1) }
          : { kind: "async" as const, name: "collision", accepts, toJSONYAsync: async () => json4y(1) };
      try {
        JSONY.document.applyPlugins([...JSONY.document.defaultPlugins, plugin]);
        await assert.rejects(JSONY.asyncEnrich(x), /ambiguous/);
      } finally {
        JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
      }
    });
  test(`[adversarial] ${name} missing payload field`, async () => {
    const n = (await JSONY.asyncEnrich(await make())) as JSONYObject;
    const field = Object.keys(n).find((k) => k !== "$m")!;
    const bad = { ...n };
    delete bad[field];
    assert.throws(() => y4js(bad));
  });
  test(`[adversarial] ${name} unknown semantic identity`, async () => {
    const n = await JSONY.asyncEnrich(await make());
    assert.throws(
      () => y4js({ ...n, $m: { ...n.$m, plugin: "missing:async:codec" } } as any),
      /missing|ambiguous/,
    );
  });
  test(`[adversarial] ${name} subclasses need explicit policy`, async () => {
    const x = (await make()) as object;
    Object.setPrototypeOf(x, Object.create(Object.getPrototypeOf(x)));
    await assert.rejects(JSONY.asyncEnrich(x), /unsupported/);
  });
}
