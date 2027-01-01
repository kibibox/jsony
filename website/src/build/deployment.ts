// FILE: website/src/build/deployment.ts
import assert from "node:assert/strict";
import { deployable, site } from "./config.ts";

assert(deployable() && process.env.JSONY_PAGES_STATE === site.state, "Unapproved Pages state");
assert.equal(site.state, "stable", "Publish and verify the stable npm release first");
for (const suffix of ["", "-cbor", "-msgpack", "-bson"]) {
  const name = "@kibibox/jsony" + suffix;
  const response = await fetch("https://registry.npmjs.org/" + name.replace("/", "%2f") + "/latest", {
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  assert(response.ok, name + " is not available");
  const pkg = (await response.json()) as { name: string; version: string };
  assert.equal(pkg.name, name);
  assert.equal(pkg.version, site.version);
}
