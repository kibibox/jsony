# Compact 1

A UTF-8 JSON text contains one node. M, A and V stand for the configured structural keys. The grammar below uses braces for records and brackets for dense lists.

    node = null | boolean | string | finite-number | [node ...] | {field:node ...}
         | {M:object-meta, field:node ...} | {M:array-meta,A:[node ...]}
         | {M:scalar-meta,V:payload}
    object-meta = {type:"object", ...}
    array-meta = {type:"array", ...}

Metadata is ordinary JSON. The [annotated rules](annotated-format.md) govern type, exact, id, local, jsNumber and plugin. A plain scalar with metadata retains its matching type and payload. A string with jsNumber true takes exactly "-0", "NaN", "Infinity" or "-Infinity". Compact adds two scalar forms with no extra metadata. Type undefined takes null. Type bigint takes canonical base-ten text matching `^(0|-?[1-9][0-9]*)$`. Neither represents a sparse slot.

A reference has type reference and a nonblank string V. Local references require local true and resolve to exactly one object or array with the corresponding nonblank id, including forward targets. External targets remain inert in documents and fail native restoration. IDs restart at n1 in first-repeat order. The encoder records a destination for each container and backpatches that destination on repetition, including a root array. No preliminary walk or input mutation. Traversal follows own ECMAScript key order, array index order and collection insertion order. Reproducibility assumes stable inputs and plugin behavior. This is unsuitable for cryptographic canonicalization.

Use JSONY.compact(document) to preserve authored metadata and IDs. JSONY.annotate(compact) expands the common domain. Plain decode returns native values and drops incidental metadata. An annotated object cannot express application dollar keys or the two new scalar types. Keep such values in compact form. Use JSON.stringify on compact documents only when ordinary JSON number rules are acceptable in metadata. Use the document writer to retain signed zero in metadata.
