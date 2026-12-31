const isUint32Array = (value: unknown): value is Uint32Array =>
  ArrayBuffer.isView(value) && Object.prototype.toString.call(value) === "[object Uint32Array]";

const isUint8Array = (value: unknown): value is Uint8Array =>
  ArrayBuffer.isView(value) && Object.prototype.toString.call(value) === "[object Uint8Array]";

export const requireUint32Array = (value: unknown): Uint32Array => {
  if (!isUint32Array(value)) throw new Error("Expected a Uint32Array");
  return value;
};

export const requireUint8Array = (value: unknown): Uint8Array => {
  if (!isUint8Array(value)) throw new Error("Expected a Uint8Array");
  return value;
};
