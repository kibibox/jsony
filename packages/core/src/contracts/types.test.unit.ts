// FILE: packages/core/src/contracts/types.test.unit.ts
import type { JSONCompatible, JSONObject, JSONYNode, JSONYInput, JSONYLike } from "../index.ts";

interface IDetails {
  readonly labels: readonly string[];
  readonly description?: string;
}
interface IProduct {
  readonly name: string;
  readonly details?: IDetails;
}
// Compiled by the package typecheck; never executed. No runtime serialization changes.
function typeChecks(product: IProduct, canonical: JSONYNode, object: JSONObject, input: JSONYInput) {
  const compatible: JSONCompatible<IProduct> = product;
  const name: string = compatible.name;
  const labels: readonly string[] | undefined = compatible.details?.labels;
  const jsony: JSONCompatible<JSONYNode> = canonical;
  const unchanged: JSONCompatible<JSONYInput> = input;
  const like: JSONYLike = object;
  const scalar: JSONCompatible<null | boolean | number | string> = null;
  const tuple: JSONCompatible<readonly [IProduct, number]> = [product, 1];
  // @ts-expect-error Ordinary interfaces do not need to satisfy a string index signature.
  const indexed: JSONObject = product;
  // @ts-expect-error Explicit optional undefined is not a JSON value.
  const undefinedProperty: JSONCompatible<{ note?: string | undefined }> = { note: undefined };
  // @ts-expect-error Undefined array values are not absent object properties.
  const undefinedArray: JSONCompatible<readonly (string | undefined)[]> = [undefined];
  // @ts-expect-error Nested functions are invalid JSON data.
  const callback: JSONCompatible<{ details: { run: () => void } }> = { details: { run() {} } };
  // @ts-expect-error Optional nested non-JSON fields remain invalid when supplied.
  const bigint: JSONCompatible<{ details?: { price: bigint } }> = { details: { price: 1n } };
  // @ts-expect-error Dates in arrays require an explicit conversion outside this type.
  const date: JSONCompatible<readonly Date[]> = [new Date()];
  // @ts-expect-error Symbols are not JSON values.
  const symbol: JSONCompatible<symbol> = Symbol();
  // @ts-expect-error Maps are not ordinary JSON objects.
  const map: JSONCompatible<Map<string, number>> = new Map();
  // @ts-expect-error Sets are not ordinary JSON arrays.
  const set: JSONCompatible<Set<string>> = new Set();
  // @ts-expect-error Top-level undefined is not JSON.
  const absent: JSONCompatible<undefined> = undefined;
  void [
    name,
    labels,
    jsony,
    unchanged,
    like,
    scalar,
    tuple,
    indexed,
    undefinedProperty,
    undefinedArray,
    callback,
    bigint,
    date,
    symbol,
    map,
    set,
    absent,
  ];
}
void typeChecks;
