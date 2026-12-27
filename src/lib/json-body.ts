import { RecognitionError } from "./vision-request";

/** Bounds the stream itself: Content-Length may be absent or wrong. */
export async function readJsonBody(
  request: Request,
  maxBytes: number,
  tooLarge: string,
): Promise<unknown> {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new RecognitionError("Pedido inválido.", 415);
  const chunks: Uint8Array[] = [];
  let length = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > maxBytes) {
      await reader.cancel();
      throw new RecognitionError(tooLarge, 413);
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new RecognitionError("Pedido inválido.");
  }
}
