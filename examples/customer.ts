// FILE: examples/customer.ts
import { JSONY } from "@kibibox/jsony";
const customer = { name: "Alice", registered: new Date(0) } as const;
const restored = JSONY.parse(JSONY.stringify(customer));
if (
  !restored ||
  typeof restored !== "object" ||
  !("registered" in restored) ||
  !(restored.registered instanceof Date)
)
  throw new TypeError("Expected a registered customer");
console.log(restored.registered.toISOString());
