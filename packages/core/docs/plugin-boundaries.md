<!-- FILE: packages/core/docs/plugin-boundaries.md -->
# Plugin boundaries

Recognition determines which plugin owns a value. Test positive and negative
examples together. A Buffer is also a Uint8Array, a File is also a Blob, and
error subclasses overlap with Error. Exactly one plugin should claim each
supported value. Reject ambiguous claims during both conversion and restoration.

## Testing a codec

1. Exercise the native constructor, a different prototype and an unsupported subclass.
2. Round-trip the value through text. Compare semantic fields, including invalid
   inputs, signed zero, nonfinite numbers and custom properties where applicable.
3. Put the same instance in a Map key and a Set. Check identity after restoration.
   For cyclic types, allocate before hydrating child references.
4. For binary views, compare offsets and backing-buffer identity. Use synthetic
   sentinel bytes outside the view to catch unintended data exposure.
5. Check failures for incompatible metadata, duplicate identifiers, dangling
   references and callbacks that throw. Run another conversion after each failure.

See the [plugin contract](plugins.md) for implementation details and the
[interoperability matrix](interoperability.md) for platform requirements.
