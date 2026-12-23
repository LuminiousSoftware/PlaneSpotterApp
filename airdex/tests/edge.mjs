import http from "node:http";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { once } from "node:events";
const user = "9324bb67-7213-4481-b1ca-90d87cbff87a";
let db;
if (process.env.TEST_DATABASE_URL) {
  const {default:url}=await import("./db-url.mjs");
  const {default:pg}=await import("pg");
  db=new pg.Client(url);
  await db.connect();
  await db.query("begin");
  await db.query("insert into auth.users values($1)",[user]);
  await db.query("insert into public.users(id,handle) values($1,'photo_test')",[user]);
}
const files = [];
let data;
const api = http.createServer(async (req, res) => {
  const body = [];
  for await (const part of req) body.push(part);
  const path = req.url.split("?")[0];
  res.setHeader("content-type", "application/json");
  if (path === "/auth/v1/user")
    return res.end(JSON.stringify({ id: user, role: "authenticated" }));
  if (path === "/rest/v1/rpc/airdex_inspect") return res.end("null");
  if (path === "/rest/v1/airports")
    return res.end(
      JSON.stringify({
        icao: "LEMG",
        lat: 36.67,
        lon: -4.49,
        tz_iana: "Europe/Madrid",
      }),
    );
  if (req.method==="DELETE" && path==="/storage/v1/object/spotting-photos") return res.end("[]");
  if (path.startsWith("/storage/v1/object/spotting-photos/")) {
    files.push(Buffer.concat(body));
    return res.end('{"Key":"photo"}');
  }
  if (path === "/rest/v1/rpc/airdex_ingest") {
    data = JSON.parse(Buffer.concat(body));
    if(db){
      const q=await db.query("select public.airdex_ingest($1,$2) x",[data.u,data.d]);
      return res.end(JSON.stringify(q.rows[0].x));
    }
    return res.end('{"status":"pending_review","points":0}');
  }
  console.error(path);
  res.statusCode = 404;
  res.end("{}");
});
api.listen(0, "127.0.0.1");
await once(api, "listening");
const fn = spawn(
  "node_modules/.bin/deno",
  [
    "run",
    "--allow-net=127.0.0.1,0.0.0.0:5457",
    "--allow-env",
    "--config",
    "supabase/functions/ingest/deno.json",
    "supabase/functions/ingest/index.ts",
  ],
  {
    env: {
      ...process.env,
      AIRDEX_TEST_PORT: "5457",
      SUPABASE_URL: "http://127.0.0.1:" + api.address().port,
      SUPABASE_SERVICE_ROLE_KEY: "local-fixture",
    },
    stdio: ["ignore", "inherit", "pipe"],
  },
);
try {
  await new Promise((ok, no) => {
    fn.stderr.on("data", (d) => {
      console.log(String(d));
      if (String(d).includes("Listening")) ok();
    });
    fn.on("exit", () => no(Error("Deno terminated")));
    setTimeout(() => no(Error("timeout")), 10000).unref();
  });
  async function send(extra = {}, png = false) {
    const form = new FormData();
    form.set(
      "photo",
      new Blob([await readFile(png ? process.env.AI_SAMPLE : "public/liner.jpg")], { type: png?"image/png":"image/jpeg" }),
      "spot.jpg",
    );
    form.set(
      "metadata",
      JSON.stringify({
        airport: "LEMG",
        captured: "2026-01-15T10:00:00Z",
        type: "B77W",
        ...extra,
      }),
    );
    return fetch("http://127.0.0.1:5457", {
      method: "POST",
      headers: { authorization: "Bearer fixture" },
      body: form,
    });
  }
  assert.equal((await send({ status: "verified" })).status, 400);
  const response = await send();
  const result = await response.json();
  assert.equal(response.status, 200, JSON.stringify(result));
  assert.equal(result.status, db ? "collected" : "pending_review");
  assert.equal(data.d.synthetic,false);
  assert.equal(data.d.collect,true);
  console.log("Human photo",data.d.confidence,db && result.status);
  assert.equal(result.points,0);
  assert.equal(data.u, user);
  assert.equal(data.d.eligible, false);
  assert.equal(data.d.visual.length, 64);
  assert.equal(files.length, 2);
  assert.equal(files[1][0], 255);
  assert.equal((await send({collect:true})).status,400);
  if(db) assert.equal((await (await send()).json()).duplicate,true);
  if(process.env.AI_SAMPLE){
    const generated=await (await send({},true)).json();
    console.log("Generated photo",data.d.confidence,generated.status,data.d.note);
    assert.equal(data.d.synthetic,true);
    assert.equal(data.d.collect,false);
    assert.equal(generated.status,"pending_review");
    assert.equal(generated.points,0);
    if(db) assert.equal((await db.query("select count(*)::int n from catches where user_id=$1",[user])).rows[0].n,2);
  }
  console.log(
    "PASS Deno image ingestion with isolated Auth, Storage and RPC fixtures",
  );
} finally {
  if(db){ await db.query("rollback"); await db.end(); }
  fn.kill();
  api.close();
}
