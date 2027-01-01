If an invoice contains a Date and two references to the same customer, a text round trip can silently turn the date into a string and split the customer into two objects. JSONY records type and identity where restoration needs them.

## Start with a value

Use `JSONY.stringify(value)` and `JSONY.parse(text)` for a compact text round trip. For a JSON column, skip the text conversion with `encode` and `decode`. Treat the result as unknown until your application checks its shape.

[Build your first example](../../../README.md) or [compare transports](../../../docs/formats.md).

## Edit a document

Start with `JSONY.enrich(value)`. Use [JSONY.document](../../../packages/core/docs/facade.md) to inspect or edit annotated nodes. Its parse result retains the document structure. Compact-only scalars such as BigInt require the value API.

## Choose a boundary

Store a whole connected graph together. Local identifiers have meaning only inside that document. When bytes belong in an application-owned store, [external storage](../../../docs/external-binary-storage.md) adds a separate, explicit provider contract. Authenticate the document before allowing reads.
