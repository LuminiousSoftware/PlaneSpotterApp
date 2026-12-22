import { webkit } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const browser = await webkit.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    offline: true,
    isMobile: true,
    hasTouch: true,
  });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => {
    window.webkit = { messageHandlers: { airShare: {
      async postMessage({kind, base64}) {
        window.shared = [kind, base64.slice(0, 6)];
        return true;
      },
    } } };
  });
  const url = pathToFileURL(process.argv[2] || "dist/index.html").href;
  await page.goto(url);
  await page.getByText("Welcome back").waitFor();
  await page.reload();
  await page.getByText("Explore sample binder").click();
  await page.locator(".founding summary").click();
  assert.equal(await page.locator(".guides article").count(), 3);
  await page.getByText("Boeing 787-9", {exact:true}).first().waitFor();
  await page.locator(".founding").screenshot({path:"/tmp/airpack.png"});
  await page.locator(".founding summary").click();
  await page.getByRole("button", {name: "Studio"}).first().click();
  await page.getByAltText("Card front").waitFor();
  await page.getByText("Save front PNG").click();
  await page.waitForFunction(() => window.shared);
  assert.deepEqual(await page.evaluate(() => window.shared), ["png","iVBORw"]);
  assert.deepEqual(errors, []);
  console.log("PASS offline WebKit local launch, reload, sample binder and simulated native share");
} finally {
  await browser.close();
}
