// FILE: packages/core/src/impl-v1/facade.config.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { JSONY, type JSONYNode, type JSONYPlugin, js4y, json4y, y4js } from "../index.ts";

class Custom {}
function isolated(run: () => void): void {
  try {
    run();
  } finally {
    JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
  }
}
const custom: JSONYPlugin = {
  name: "custom",
  accepts: (v) => v instanceof Custom,
  toJSONY: () => json4y("custom"),
};
test("configuration initially uses the canonical default set", () =>
  assert.ok(y4js(JSONY.enrich(new Date(0))) instanceof Date));
for (const repeat of [1, 2, 5])
  test(`configuration replacement/restoration repeated ${repeat}`, () =>
    isolated(() => {
      for (let i = 0; i < repeat; i++) {
        JSONY.document.applyPlugins([custom]);
        assert.equal(JSONY.plain(new Custom()), "custom");
        assert.throws(() => JSONY.enrich(new Date(0)), /unsupported/);
        JSONY.document.applyPlugins([]);
        assert.throws(() => JSONY.enrich(new Custom()), /unsupported/);
        JSONY.document.applyPlugins(JSONY.document.defaultPlugins);
        assert.ok(y4js(JSONY.enrich(new Date(0))) instanceof Date);
      }
    }));
test("configuration defensively copies array and plugin method slots", () =>
  isolated(() => {
    const plugin = { ...custom },
      source = [plugin];
    JSONY.document.applyPlugins(source);
    source.length = 0;
    plugin.accepts = () => false;
    plugin.toJSONY = () => json4y("changed");
    assert.equal(JSONY.plain(new Custom()), "custom");
  }));
test("defaults cannot be pushed or overwritten", () => {
  assert.equal(Reflect.set(JSONY.document.defaultPlugins, "0", custom), false);
});
for (const method of ["enrich", "plain", "stringify", "simplify"] as const)
  test(`snapshot ${method} survives predicate reconfiguration`, () =>
    isolated(() => {
      const events: string[] = [];
      const plugin: JSONYPlugin = {
        name: "snapshot",
        accepts: (v) => {
          events.push("accept");
          JSONY.document.applyPlugins([]);
          return v instanceof Custom;
        },
        toJSONY: () => json4y("ok"),
      };
      JSONY.document.applyPlugins([plugin]);
      const value = JSONY.document[method]([new Custom(), new Custom()]);
      assert.ok(value);
      assert.deepEqual(events, ["accept", "accept"]);
      assert.throws(() => JSONY.enrich(new Custom()), /unsupported/);
    }));
for (const method of ["enrich", "plain", "stringify", "simplify"] as const)
  test(`snapshot ${method} survives aware recursive facade entry`, () =>
    isolated(() => {
      class A {
        toJSONY(): JSONYNode {
          JSONY.document.applyPlugins([]);
          return JSONY.enrich(new Custom());
        }
      }
      JSONY.document.applyPlugins([custom]);
      assert.ok(JSONY.document[method]([new A(), new Custom()]));
      assert.throws(() => JSONY.enrich(new Custom()), /unsupported/);
    }));
for (const stage of ["accepts", "convert", "aware"])
  test(`graph: configuration during ${stage} preserves cyclic operation snapshot`, () =>
    isolated(() => {
      const root: { map: Map<unknown, unknown>; custom?: unknown; self?: unknown } = { map: new Map() };
      root.self = root;
      root.map.set(root, root.map);
      const plugin: JSONYPlugin = {
        ...custom,
        accepts: (v) => {
          if (stage === "accepts") JSONY.document.applyPlugins([]);
          return v instanceof Custom;
        },
        toJSONY: () => {
          if (stage === "convert") JSONY.document.applyPlugins([]);
          return json4y("ok");
        },
      };
      class A {
        toJSONY() {
          JSONY.document.applyPlugins([]);
          return JSONY.enrich(new Custom());
        }
      }
      root.custom = stage === "aware" ? new A() : new Custom();
      JSONY.document.applyPlugins([plugin, ...JSONY.document.defaultPlugins]);
      const result = y4js(JSONY.enrich(root)) as typeof root;
      assert.equal(result.self, result);
      assert.equal(result.map.get(result), result.map);
      assert.throws(() => JSONY.enrich(new Date(0)), /unsupported/);
    }));
test("configuration ambiguity remains a hard failure", () =>
  isolated(() => {
    JSONY.document.applyPlugins([custom, custom]);
    assert.throws(() => JSONY.enrich(new Custom()), /ambiguous/);
  }));
test("failed operation releases snapshot for next top-level operation", () =>
  isolated(() => {
    const plugin: JSONYPlugin = {
      ...custom,
      toJSONY: () => {
        JSONY.document.applyPlugins([]);
        throw new Error("broken");
      },
    };
    JSONY.document.applyPlugins([plugin]);
    assert.throws(() => JSONY.enrich(new Custom()), /broken/);
    assert.throws(() => JSONY.enrich(new Date(0)), /unsupported/);
  }));
test("low-level explicit configuration remains independent", () =>
  isolated(() => {
    JSONY.document.applyPlugins([]);
    assert.ok(y4js(js4y(new Date(0))) instanceof Date);
    assert.equal(y4js(js4y(new Custom(), { plugins: [custom] })), "custom");
  }));
test("invalid replacement is atomic", () =>
  isolated(() => {
    JSONY.document.applyPlugins([custom]);
    assert.throws(() => JSONY.document.applyPlugins([{} as JSONYPlugin]), /configuration/);
    assert.equal(JSONY.plain(new Custom()), "custom");
  }));
test("configuration captures prototype-defined plugin methods", () =>
  isolated(() => {
    class Plugin implements JSONYPlugin {
      name = "class";
      accepts(v: unknown) {
        return v instanceof Custom;
      }
      toJSONY() {
        return json4y("class");
      }
    }
    JSONY.document.applyPlugins([new Plugin()]);
    assert.equal(JSONY.plain(new Custom()), "class");
  }));
