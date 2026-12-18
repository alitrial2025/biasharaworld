import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { readWebhookBody } from "../src/lib/backend/webhook-body.mjs";

test("Webhook body reader preserves the original bytes used to verify signatures", async () => {
  const bytes = Buffer.from('{ "name": "Mũgũnda" }');
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(bytes.subarray(0, 13));
      controller.enqueue(bytes.subarray(13));
      controller.close();
    },
  });
  const request = new Request("https://webhook.example", { method: "POST", body, duplex: "half" });
  const signature = (data) => createHmac("sha256", "fixture").update(data).digest("hex");
  assert.equal(signature(await readWebhookBody(request)), signature(bytes));
  assert.equal(body.locked, false);
});

test("Webhook body reader enforces the limit on declared and streamed lengths", async () => {
  const bytes = new Uint8Array(1_000_000);
  const atLimit = new Request("https://webhook.example", { method: "POST", body: bytes });
  assert.equal((await readWebhookBody(atLimit)).length, bytes.length);

  const declaredOversize = new Request("https://webhook.example", {
    method: "POST", body: "fixture", headers: { "Content-Length": "1000001" },
  });
  assert.equal(await readWebhookBody(declaredOversize), null);
  assert.equal(declaredOversize.bodyUsed, false);

  let cancelled = false;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(bytes.subarray(0, 65_536));
      controller.enqueue(bytes.subarray(65_536));
      controller.enqueue(Uint8Array.of(1));
    },
    cancel() { cancelled = true; },
  });
  const streamedOversize = new Request("https://webhook.example", { method: "POST", body: stream, duplex: "half" });
  assert.equal(await readWebhookBody(streamedOversize), null);
  assert.equal(cancelled, true);
  assert.equal(stream.locked, false);
});
