import { chromium, webkit } from "playwright";
import { PDFDocument } from "pdf-lib";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const browser = process.env.WEBKIT ? await webkit.launch() : await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    acceptDownloads: true,
  });
  p.setDefaultTimeout(9000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  const click = (name) => p.getByRole("button", { name }).first().click();
  const shot = async (n) => {
    await p.waitForTimeout(300);
    await p.screenshot({ path: "/tmp/ad-" + n + ".png", fullPage: true });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "overflow " + n,
    );
  };
  await p.goto(process.env.APP_URL || "http://localhost:5173/");
  await p.getByText("Welcome back").waitFor();
  await shot("login");
  await p.route("**/auth/v1/token**", route => route.fulfill({
    status: 400,
    json: { message: "Invalid login credentials", code: "invalid_credentials" },
  }));
  await p.getByLabel("Email").fill("test@example.invalid");
  await p.getByLabel("Password").fill("invalid-password");
  await click("Sign in");
  await p.getByText("Invalid login credentials").waitFor();
  await click("Explore sample");
  await shot("binder");
  await click("Filters");
  await p.getByLabel("Rarity").selectOption("Legendary");
  assert(await p.locator(".tile").count() > 0);
  assert.equal(await p.locator(".tile:not([aria-label*=Legendary])").count(), 0);
  await p.getByLabel("Rarity").selectOption("");
  await click("Filters");
  await click("In review");
  await shot("pending");
  await click("Capture");
  await shot("capture");
  await p.setViewportSize({width:320,height:780});
  await shot("narrow-capture");
  await p.setViewportSize({width:390,height:844});
  const upload = p.getByLabel("Upload", { exact: true });
  await upload.setInputFiles("public/liner.jpg");
  await p.getByAltText("Selected aircraft").waitFor();
  await upload.setInputFiles({
    name: "oversized.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.alloc(8388609),
  });
  await p.getByText("Use JPEG or PNG up to 8 MB.").waitFor();
  assert.equal(await p.getByAltText("Selected aircraft").count(), 0);
  await click("Ranks");
  await shot("ranks");
  await click("Review");
  await shot("review");
  await click("Reject");
  await p.getByText("Add a reason or question first.").waitFor();
  await click("Approve");
  await p.getByText("Queue clear").waitFor();
  await p.evaluate(() => { location.hash = "catch/sample-1"; });
  await p.getByAltText("Card front").waitFor();
  await shot("studio");
  await click("Show back");
  await p.getByAltText("Card back").waitFor();
  await shot("back");
  async function download(title) {
    const downloading = p.waitForEvent("download");
    await click(title);
    return fs.readFile(await (await downloading).path());
  }
  const png = await download("Save back PNG");
  assert.equal(png.readUInt32BE(16), 756);
  assert.equal(png.readUInt32BE(20), 1056);
  for (const [paper, w, h] of [
    ["A4", 210, 297],
    ["LETTER", 215.9, 279.4],
  ]) {
    await p.getByLabel("Paper size").selectOption(paper);
    const file = await download("Download 3");
    const pdf = await PDFDocument.load(file);
    assert.equal(pdf.getPageCount(), 2);
    for (const page of pdf.getPages()) {
      assert(Math.abs((page.getWidth() * 25.4) / 72 - w) < 0.001);
      assert(Math.abs((page.getHeight() * 25.4) / 72 - h) < 0.001);
    }
    await fs.writeFile("/tmp/ad-" + paper + ".pdf", file);
  }
  await click("Binder");
  await p.setViewportSize({ width: 1366, height: 840 });
  await shot("desktop");
  await click("Sign out");
  await shot("welcome");
  assert.deepEqual(errors, []);
  console.log("PASS mobile, desktop, review, PNG and both duplex PDFs");
} finally {
  await browser.close();
}
