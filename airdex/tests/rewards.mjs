import { webkit } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const browser = await webkit.launch();
try {
  const page = await browser.newPage({ viewport: {width:390,height:844} });
  page.setDefaultTimeout(6000);
  const user = {id: "00000000-0000-4000-8000-000000000001", handle: "fixture", xp: 0, rank_tier: "Cadet"};
  let rewards = [];
  let catches = [];
  let attempts=0;
  const status=process.env.TEST_COLLECT ? "collected" : "pending_review";
  const airport = {icao:"LEMG",iata:"AGP",name:"Málaga",tz_iana:"Europe/Madrid"};
  const plane = {icao:"A320",family:"Airbus A320",rarity_tier:"Common"};

  await page.route("https://**/*", route => {
    const path = new URL(route.request().url()).pathname;
    if(path.endsWith("/ingest")) {
      if(process.env.FIELD_TEST && attempts++===0)return route.abort("internetdisconnected");
      catches = [{id:"crop",user_id:user.id,status,aircraft_icao:"A320",
        airport_icao:"LEMG",telemetry_candidates:[],confidence:0,evidence_note:"Detector unavailable", points_awarded:0,thumb_url:"/test.jpg",created_at:new Date().toISOString()}];
      return route.fulfill({json:{id:"crop",status,points:0}});
    }
    const json = path.endsWith("/token")
      ? {access_token:"test-only",refresh_token:"fixture",expires_in:3600,token_type:"bearer",user}
      : path.endsWith("/airports") ? [airport]
      : path.endsWith("/aircraft_types") ? [plane]
      : path.endsWith("/catches") ? catches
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
  await page.locator(".tile.unseen").click();
  await page.getByRole("dialog").getByText("Log a catch").click();
  assert.equal(await page.locator('select[name="type"]').inputValue(),"A320");
  assert.equal(await page.locator('input[name="hex"]').count(),0);
  await page.getByLabel("Upload",{exact:true}).setInputFiles("public/liner.jpg");
  if(process.env.FIELD_TEST){
    await page.locator(".drop img").waitFor();
    await page.getByLabel("Upload",{exact:true}).setInputFiles({name:"broken.jpg",mimeType:"image/jpeg",buffer:Buffer.from("broken")});
    await page.getByText(/Previous photo kept/).waitFor();
    await page.locator(".drop img").waitFor();
    const {default:jpeg}=await import("jpeg-js");
    const large=jpeg.encode({width:6000,height:4000,data:Buffer.alloc(6000*4000*4,190)},88).data;
    await page.getByLabel("Upload",{exact:true}).setInputFiles({name:"large.jpg",mimeType:"image/jpeg",buffer:large});
    await page.getByText(/Using a smaller JPEG/).waitFor();
    await page.waitForFunction(()=>document.querySelector(".drop img")?.naturalWidth===2200);
    await page.locator("input[name=reg]").fill("OH-ABC");
    await page.getByText("Submit catch").click();
    await page.getByText(/Upload unconfirmed/).waitFor();
    await page.locator("nav").getByText("Binder").click();
    await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
    await page.getByText("Return to catch").click();
    assert.equal(await page.locator("input[name=reg]").inputValue(),"OH-ABC");
    assert.equal(await page.locator("select[name=type]").inputValue(),"A320");
    assert.equal(await page.locator(".drop img").evaluate(img=>img.naturalWidth),2200);
    console.log("PASS broken replacement, 24MP resize, lost connection, focus and tab draft");
  }
  await page.getByText("Submit catch").click();
  if(status==="collected"){
    await page.getByRole("heading",{name:"COLLECTED"}).waitFor();
    assert.equal(await page.getByText("Check status").count(),0);
    await page.getByText("View binder").click();
    await page.locator(".tile .collected").waitFor();
    await page.locator(".tile .collected").click();
    await page.getByText(/Counts toward sets and badges/).waitFor();
    console.log("PASS automatic personal collection and detail");
  } else {
  await page.getByText("Queued for review").waitFor();
  await page.locator('button[title="Refresh"]:enabled').waitFor();
  catches[0].status = "verified";
  catches[0].points_awarded = user.xp = 50;
  await page.getByText("Check status").click();
  await page.getByRole("heading",{name:"VERIFIED"}).waitFor();
  await page.getByText("View binder").click();
  await page.locator(".tile .verified").waitFor();
  assert.equal(await page.locator(".tile .verified").innerText(),"+50 XP");
  console.log("PASS slot preselection, upload without hex, status refresh and verified binder");
  }
} finally {
  await browser.close();
}
