// FILE: packages/core/src/plugin/index.ts

import { AggregateErrorPlugin } from "./AggregateError.ts";
import { ArrayBufferPlugin } from "./ArrayBuffer.ts";
import { BigInt64ArrayPlugin } from "./BigInt64Array.ts";
import { BigUint64ArrayPlugin } from "./BigUint64Array.ts";
import { DataViewPlugin } from "./DataView.ts";
import { DatePlugin } from "./Date.ts";
import { ErrorPlugin } from "./Error.ts";
import { EvalErrorPlugin } from "./EvalError.ts";
import { Float32ArrayPlugin } from "./Float32Array.ts";
import { Float64ArrayPlugin } from "./Float64Array.ts";
import { Int8ArrayPlugin } from "./Int8Array.ts";
import { Int16ArrayPlugin } from "./Int16Array.ts";
import { Int32ArrayPlugin } from "./Int32Array.ts";
import { MapPlugin } from "./Map.ts";
import { RangeErrorPlugin } from "./RangeError.ts";
import { ReferenceErrorPlugin } from "./ReferenceError.ts";
import { RegExpPlugin } from "./RegExp.ts";
import { SetPlugin } from "./Set.ts";
import { SharedArrayBufferPlugin } from "./SharedArrayBuffer.ts";
import { SyntaxErrorPlugin } from "./SyntaxError.ts";
import { TypeErrorPlugin } from "./TypeError.ts";
import { Uint8ArrayPlugin } from "./Uint8Array.ts";
import { Uint8ClampedArrayPlugin } from "./Uint8ClampedArray.ts";
import { Uint16ArrayPlugin } from "./Uint16Array.ts";
import { Uint32ArrayPlugin } from "./Uint32Array.ts";
import { URIErrorPlugin } from "./URIError.ts";
import { URLPlugin } from "./URL.ts";
import { URLSearchParamsPlugin } from "./URLSearchParams.ts";

export {
  AggregateErrorPlugin,
  ArrayBufferPlugin,
  BigInt64ArrayPlugin,
  BigUint64ArrayPlugin,
  DataViewPlugin,
  DatePlugin,
  ErrorPlugin,
  EvalErrorPlugin,
  Float32ArrayPlugin,
  Float64ArrayPlugin,
  Int8ArrayPlugin,
  Int16ArrayPlugin,
  Int32ArrayPlugin,
  MapPlugin,
  RangeErrorPlugin,
  ReferenceErrorPlugin,
  RegExpPlugin,
  SetPlugin,
  SharedArrayBufferPlugin,
  SyntaxErrorPlugin,
  TypeErrorPlugin,
  Uint8ArrayPlugin,
  Uint8ClampedArrayPlugin,
  Uint16ArrayPlugin,
  Uint32ArrayPlugin,
  URIErrorPlugin,
  URLPlugin,
  URLSearchParamsPlugin,
};
export const defaultJSONYPlugins = Object.freeze(
  [
    DatePlugin,
    RegExpPlugin,
    MapPlugin,
    SetPlugin,
    URLPlugin,
    URLSearchParamsPlugin,
    ArrayBufferPlugin,
    SharedArrayBufferPlugin,
    DataViewPlugin,
    Int8ArrayPlugin,
    Uint8ArrayPlugin,
    Uint8ClampedArrayPlugin,
    Int16ArrayPlugin,
    Uint16ArrayPlugin,
    Int32ArrayPlugin,
    Uint32ArrayPlugin,
    Float32ArrayPlugin,
    Float64ArrayPlugin,
    BigInt64ArrayPlugin,
    BigUint64ArrayPlugin,
    ErrorPlugin,
    TypeErrorPlugin,
    RangeErrorPlugin,
    ReferenceErrorPlugin,
    SyntaxErrorPlugin,
    URIErrorPlugin,
    EvalErrorPlugin,
    AggregateErrorPlugin,
  ].map((plugin) => Object.freeze(plugin)),
);

import { BlobPlugin } from "./Blob.ts";
import { BufferPlugin } from "./Buffer.ts";
import { CryptoKeyPlugin } from "./CryptoKey.ts";
import { FilePlugin } from "./File.ts";
import { PromisePlugin } from "./Promise.ts";
import { ReadableStreamPlugin } from "./ReadableStream.ts";
import { RequestPlugin } from "./Request.ts";
import { ResponsePlugin } from "./Response.ts";
import { TransformStreamPlugin } from "./TransformStream.ts";
import { WeakMapPlugin } from "./WeakMap.ts";
import { WeakSetPlugin } from "./WeakSet.ts";
import { WebAssemblyInstancePlugin } from "./WebAssemblyInstance.ts";
import { WebAssemblyMemoryPlugin } from "./WebAssemblyMemory.ts";
import { WebAssemblyModulePlugin } from "./WebAssemblyModule.ts";
import { WritableStreamPlugin } from "./WritableStream.ts";

export {
  BlobPlugin,
  BufferPlugin,
  CryptoKeyPlugin,
  FilePlugin,
  PromisePlugin,
  ReadableStreamPlugin,
  RequestPlugin,
  ResponsePlugin,
  TransformStreamPlugin,
  WeakMapPlugin,
  WeakSetPlugin,
  WebAssemblyInstancePlugin,
  WebAssemblyMemoryPlugin,
  WebAssemblyModulePlugin,
  WritableStreamPlugin,
};
export const defaultSystemPlugins = Object.freeze(
  [
    ...defaultJSONYPlugins,
    BlobPlugin,
    FilePlugin,
    BufferPlugin,
    PromisePlugin,
    ReadableStreamPlugin,
    WritableStreamPlugin,
    TransformStreamPlugin,
    RequestPlugin,
    ResponsePlugin,
    CryptoKeyPlugin,
    WebAssemblyModulePlugin,
    WebAssemblyMemoryPlugin,
    WebAssemblyInstancePlugin,
    WeakMapPlugin,
    WeakSetPlugin,
  ].map((plugin) => Object.freeze(plugin)),
);
