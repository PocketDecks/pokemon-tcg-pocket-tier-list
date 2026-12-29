const MAX_BODY_BYTES = 16_384;

const isBytes = (value: unknown): value is Uint8Array =>
  Object.prototype.toString.call(value) === "[object Uint8Array]";

export const readBody = async (request: Request): Promise<string | null> => {
  const declared = request.headers.get("content-length");
  if (declared !== null && Number(declared) > MAX_BODY_BYTES) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const result: unknown = await reader.read();
    if (typeof result !== "object" || result === null || !("done" in result) || !("value" in result)) {
      throw new Error("request body reader returned an unexpected result");
    }
    const { done, value } = result;
    if (done) break;
    if (!isBytes(value)) {
      throw new Error("request body reader returned a non-byte chunk");
    }
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
};
