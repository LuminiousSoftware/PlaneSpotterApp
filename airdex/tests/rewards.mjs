import { webkit } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const browser = await webkit.launch();
try {
  const page = await browser.newPage({ viewport: {width:390,height:844} });
  page.setDefaultTimeout(6000);
  const user = {id: "00000000-0000-4000-8000-000000000001", handle: "fixture", xp: 0, rank_tier: "Cadet"};
  let rewards = [];
  await page.route("https://**/*", route => {
    const path = new URL(route.request().url()).pathname;
    const json = path.endsWith("/token")
      ? {access_token:"test-only",refresh_token:"fixture",expires_in:3600,token_type:"bearer",user}
      : path.endsWith("/users") ? [user]
      : path.endsWith("/airdex_action") ? {reviewer:false,requests:[]}
      : path.endsWith("/reward_packs") ? rewards : [];
    return route.fulfill({ json });
  });
  await page.goto(pathToFileURL(process.argv[2] || "dist/index.html").href);
  await page.getByLabel("Email").fill("test@example.invalid");
  await page.getByLabel("Password").fill("test-only");
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await page.getByText("My binder").waitFor();
  assert.equal(await page.locator(".founding").count(),0);
  rewards = [{id:"fixture", title:"Jet club", description:"Spotting notes", cards:[
    {code:"TEST",name:"New guide",cue:"Look for winglets",color:"#ffba55"}
  ]}];
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.getByText("Jet club").waitFor();
  await page.locator(".founding summary").click();
  await page.getByText("New guide").waitFor();
  rewards = [];
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.getByText("Jet club").waitFor({state:"detached"});
  console.log("PASS reward grant and removal on resume using simulated API responses");
} finally {
  await browser.close();
}
