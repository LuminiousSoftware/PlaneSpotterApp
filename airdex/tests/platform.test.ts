import test from "node:test";
import assert from "node:assert/strict";

test("iOS deep link and share bridge handle PNG, PDF and cancellation", async () => {
  const messages: unknown[] = [];
  const airShare = {
    async postMessage(data: unknown) {
      messages.push(data);
      return messages.length === 1;
    },
  };
  class Reader {
    result = "";
    onload = () => {};
    async readAsDataURL(blob: Blob) {
      this.result = "data:" + blob.type + ";base64," + Buffer.from(await blob.arrayBuffer()).toString("base64");
      this.onload();
    }
  }
  Object.assign(globalThis, {
    window: { webkit: { messageHandlers: { airShare } } },
    location: { protocol: "airapp:" },
    FileReader: Reader,
  });
  const { cardLink, saveFile } = await import("../src/platform");
  const id = crypto.randomUUID();
  assert.equal(cardLink(id), "airdex://catch/" + id);
  const png = new Blob([new Uint8Array([137,80,78,71])], {type:"image/png"});
  const pdf = new Blob(["%PDF"], {type:"application/pdf"});
  assert.equal(await saveFile(png, "test.png"), "Shared · test.png");
  assert.equal(await saveFile(pdf, "test.pdf"), "Sharing cancelled");
  assert.deepEqual(messages, [{kind:"png",base64:"iVBORw=="},{kind:"pdf",base64:"JVBERg=="}]);
});
