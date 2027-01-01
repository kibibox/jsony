// FILE: packages/core/src/contracts/validation.mutation.test.unit.ts
import assert from "node:assert/strict";
import test from "node:test";
import { isJSONY, type JSONValue, js4y, json4y, validateJSONY } from "../index.ts";

const nodes = [
  json4y({ a: 1 }),
  json4y([1]),
  json4y("x"),
  json4y(1),
  json4y(true),
  json4y(null),
  { $m: { type: "reference" }, $v: "anchor" },
];
const mutations: Record<string, (node: Record<string, unknown>) => void> = {
  "missing metadata": (n) => {
    delete n.$m;
  },
  "null metadata": (n) => {
    n.$m = null;
  },
  "array metadata": (n) => {
    n.$m = [];
  },
  "unknown type": (n) => {
    n.$m = { type: "mystery" };
  },
  "missing type": (n) => {
    n.$m = {};
  },
  "invalid exact": (n) => {
    (n.$m as Record<string, unknown>).exact = " ";
  },
  "invalid local": (n) => {
    (n.$m as Record<string, unknown>).local = false;
  },
  "invalid number marker": (n) => {
    (n.$m as Record<string, unknown>).jsNumber = false;
  },
  "unexpected protocol": (n) => {
    n.$extra = json4y(null);
  },
  "undefined metadata": (n) => {
    (n.$m as Record<string, unknown>).consumer = undefined;
  },
};
for (const original of nodes)
  for (const [name, mutate] of Object.entries(mutations)) {
    test(`grammar mutation ${original.$m.type}: ${name}`, () => {
      const node = structuredClone(original) as unknown as Record<string, unknown>;
      mutate(node);
      let message = "";
      for (let attempt = 0; attempt < 2; attempt++) {
        assert.throws(
          () => validateJSONY(node),
          (error: unknown) => {
            assert.ok(error instanceof TypeError);
            if (attempt) assert.equal(error.message, message);
            message = error.message;
            return true;
          },
        );
        assert.equal(isJSONY(node), false);
      }
      assert.throws(() => validateJSONY({ $m: { type: "array" }, $a: [node] }), TypeError);
    });
  }
for (const key of ["$m", "$a", "$v", "$x", "$$", "$meta", "$anything"]) {
  for (const location of ["root", "object", "array"])
    test(`reserved ${key} at ${location}`, () => {
      const child = { [key]: 1 };
      const value = location === "root" ? child : location === "array" ? [child] : { nested: child };
      assert.throws(() => json4y(value as JSONValue), /reserved/);
      assert.throws(() => js4y(value), /reserved/);
    });
}
