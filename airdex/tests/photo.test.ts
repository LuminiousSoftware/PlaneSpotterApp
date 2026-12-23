import { test } from "node:test";
import assert from "node:assert/strict";
import { cameraSegment } from "../src/photo";
test("Scaled JPEG retains EXIF without rotating twice or editing original", () => {
  const bytes = new Uint8Array([
    255, 216, 255, 225, 0, 34, 69, 120, 105, 102, 0, 0, 73, 73, 42, 0, 8, 0, 0,
    0, 1, 0, 18, 1, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0, 255, 217,
  ]);
  const segment = cameraSegment(bytes);
  assert.equal(segment?.[28], 1);
  assert.equal(bytes[30], 6);
  assert.equal(cameraSegment(bytes.slice(0, 30)), undefined);
  assert.equal(cameraSegment(new Uint8Array([137, 80, 78, 71])), undefined);
});
