const maxWebhookBytes = 1_000_000;

/** @param {Request} request @returns {Promise<Buffer | null>} */
export async function readWebhookBody(request) {
  if (Number(request.headers.get("content-length")) > maxWebhookBytes) return null;
  const reader = request.body?.getReader();
  let body = Buffer.alloc(0);
  if (!reader) return body;

  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return body.subarray(0, size);
      const nextSize = size + value.byteLength;
      if (nextSize > maxWebhookBytes) {
        void reader.cancel().catch(() => undefined);
        return null;
      }
      if (nextSize > body.length) {
        const grown = Buffer.allocUnsafe(Math.min(maxWebhookBytes, Math.max(4096, body.length * 2, nextSize)));
        grown.set(body.subarray(0, size));
        body = grown;
      }
      body.set(value, size);
      size = nextSize;
    }
  } finally {
    reader.releaseLock();
  }
}
