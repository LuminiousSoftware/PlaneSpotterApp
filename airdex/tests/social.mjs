import { webkit } from "playwright";
import { pathToFileURL } from "node:url";
import {randomUUID} from "node:crypto";
import pg from "pg";
import assert from "node:assert/strict";
import testURL from "./db-url.mjs";

const pool = new pg.Pool({connectionString:testURL});
const browser = await webkit.launch();
const errors = [];
async function player(handle, founder) {
  const id = randomUUID();
  await pool.query("insert into auth.users values($1)",[id]);
  await pool.query("insert into users(id,handle) values($1,$2)",[id,handle]);
  if (founder) await pool.query("insert into user_rewards(user_id,pack_id) values($1,'founding')",[id]);
  const page = await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true});
  page.setDefaultTimeout(6000);
  page.on("pageerror",err=>errors.push(err.message));
  // Simulate Auth and HTTP transport, run the real app RPCs as separate authenticated users.
  await page.route("https://**/*",async route=>{
    const path = new URL(route.request().url()).pathname;
    const c = await pool.connect();
    let json = [];
    let status=200;
    try {
      await c.query("begin");
      await c.query("select set_config('request.jwt.claim.sub',$1,true)",[id]);
      await c.query("set local role authenticated");
      if (path.endsWith("/token")) json={access_token:"test-only",refresh_token:"fixture",expires_in:3600,token_type:"bearer",user:{id}};
      if (path.endsWith("/airports")) json=(await c.query("select * from airports")).rows;
      if (path.endsWith("/aircraft_types")) json=(await c.query("select * from aircraft_types")).rows;
      if (path.endsWith("/nearby")) json={code:"EFHK",rows:[{type:"A321",tail:"OH-AAA",flight:"FIN123",at:Date.now(),km:3,bearing:"NW",alt:500,speed:150}]};
      if (path.endsWith("/users") && route.request().method()==="PATCH"){
        const {home_airport}=route.request().postDataJSON();
        json=(await c.query("update users set home_airport=$1 where id=$2 returning home_airport",[home_airport,id])).rows[0];
      } else if (path.endsWith("/users")) json=(await c.query("select * from users")).rows;
      if (path.endsWith("/weekly_challenges")) json=(await c.query("select * from weekly_challenges")).rows;
      if (path.endsWith("/airdex_action")) {
        const {op,d}=route.request().postDataJSON();
        json=(await c.query("select public.airdex_action($1,$2) as result",[op,d])).rows[0].result;
      }
      await c.query("commit");
    } catch (e) {
      await c.query("rollback");
      status=400;
      json={message:e.message};
    } finally {c.release();}
    await route.fulfill({status,json});
  });
  await page.goto(pathToFileURL(process.argv[2] || "dist/index.html").href);
  await page.getByLabel("Email").fill(handle+"@example.invalid");
  await page.getByLabel("Password").fill("test-only");
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await page.getByText("My binder").waitFor();
  assert.equal(await page.locator("nav").getByText("Friends").count(), 1);
  return page;
}
const tap=(p,name)=>p.getByRole("button",{name,exact:true}).click();
const refresh=p=>p.getByTitle("Refresh",{exact:true}).click();
try {
  const a=await player("luminious",true), b=await player("wingtip",false);
  await a.getByLabel("Home region and airport").selectOption("EFHK");
  await a.getByText("Home runway · HEL").waitFor();
  assert.equal(await b.getByLabel("Home region and airport").inputValue(),"");
  await a.getByText("Nearby",{exact:true}).click();
  await a.getByText(/FIN123/).waitFor();
  await a.getByText(/Show only types/).click();
  await a.getByText(/FIN123/).click();
  assert.equal(await a.locator('select[name="type"]').inputValue(),"A321");
  assert.equal(await a.locator('select:has(option[value="EFHK"])').first().inputValue(),"EFHK");
  await tap(a,"Ranks");
  await a.getByText("Home runway · HEL").waitFor();
  assert.equal(await a.getByText(/Widebody at Málaga/).count(),0);
  console.log("PASS regional quests, nearby fixture and capture handoff");
  await a.getByText("Founding Spotter",{exact:true}).waitFor();
  await a.screenshot({path:"/tmp/air-ranks105.png"});
  await tap(a,"First sighting");
  await a.getByText(/Collect your first aircraft/).waitFor();
  await tap(a,"First sighting");
  await tap(b,"Ranks");
  assert.equal(await b.getByText("Founding Spotter").count(),0);
  await tap(a,"Friends");
  await tap(b,"Friends");
  await a.getByLabel("Friend handle").fill("@WingTip");
  await tap(a,"Send request");
  await a.getByText("Sent requests",{exact:false}).waitFor();
  await refresh(b);
  await tap(b,"Accept");
  await b.getByText("My friends · 1").waitFor();
  await refresh(a);
  await a.getByText("My friends · 1").waitFor();
  await a.screenshot({path:"/tmp/air-friends105.png"});
  await tap(a,"Remove");
  await tap(a,"Confirm removal");
  await a.getByText("My friends · 0").waitFor();
  await refresh(b);
  await b.getByText("My friends · 0").waitFor();
  for (const p of [a,b]) assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log("PASS badge ownership and two WebKit sessions with real PostgreSQL friend operations");
} finally {
  await browser.close();
  await pool.end();
}
