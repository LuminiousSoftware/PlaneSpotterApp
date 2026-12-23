import { webkit } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
const fleet = JSON.parse(fs.readFileSync("src/fleet.ts","utf8").split("fleet = ")[1].split(".map(")[0].replace(/,\s*\]$/u,"]"));
const browser=await webkit.launch();
try {
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,offline:true});
  page.setDefaultTimeout(6000);
  await page.addInitScript(()=>{window.webkit={messageHandlers:{airTail:{async postMessage(image){
    if(!image.startsWith("/9j/")) throw Error("not JPEG");
    return ["OO-SNA", "BRUSSELS AIRLINES"];
  }}}}});
  await page.goto(pathToFileURL(process.argv[2]||"dist/index.html").href);
  await page.getByText("Explore sample binder").click();
  await page.locator(".schoolLaunch").waitFor();
  assert.equal(await page.locator(".tile").count(),100);
  await page.screenshot({path:"/tmp/air110binder.png"});
  await page.getByText("Sets",{exact:true}).click();
  assert.equal(await page.locator(".sets article").count(),10);
  await page.screenshot({path:"/tmp/air110sets.png"});
  await page.getByText("Collection",{exact:true}).click();
  await page.locator(".schoolLaunch").click();
  for(let i=0;i<5;i++){
    const q=await page.locator(".quizArt h2").innerText();
    const correct=fleet.find(row=>row[i%2]===q)[1-i%2];
    if(!i)await page.screenshot({path:"/tmp/air110school.png"});
    await page.getByRole("button",{name:correct,exact:true}).click();
    await page.locator(".school .primary").click();
  }
  await page.getByText("5 / 5 correct").waitFor();
  await page.getByLabel("Close game").click();
  await page.reload();
  await page.getByText("Explore sample binder").click();
  await page.locator(".schoolLaunch").getByText("5/100").waitFor();
  await page.locator("nav").getByText("Capture").click();
  await page.getByLabel("Upload",{exact:true}).setInputFiles("public/liner.jpg");
  await page.getByRole("button",{name:"OO-SNA"}).click();
  assert.equal(await page.locator("input[name=reg]").inputValue(),"OO-SNA");
  await page.getByLabel("Search aircraft types").fill("Beluga");
  assert.equal(await page.locator("select[name=type] option").count(),3);
  console.log("PASS full offline round, persistent stars, registration bridge fixture and model search");
} finally {await browser.close();}
