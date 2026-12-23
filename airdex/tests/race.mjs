import testURL from "./db-url.mjs";
import pg from "pg";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const pool = new pg.Pool({ connectionString: testURL });
const [owner, r1, r2, id] = Array.from({ length: 4 }, () => randomUUID());
async function as(user, sql, params = []) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query("select set_config('request.jwt.claim.sub',$1,true)", [user]);
    await c.query("set local role authenticated");
    const result = await c.query(sql, params);
    await c.query("commit");
    return result.rows;
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}
const action = (user, op, d = {}) =>
  as(user, "select public.airdex_action($1,$2) x", [op, d]).then((r) => r[0].x);
try {
  for (const u of [owner, r1, r2]) {
    await pool.query("insert into auth.users values($1)", [u]);
    await action(u, "profile", { handle: "p" + u.slice(0, 8) });
    await pool.query("insert into airdex.reviewers values($1)", [u]);
  }
  await pool.query("insert into user_rewards(user_id,pack_id) values ($1,'founding')", [owner]);
  assert.equal((await as(owner, "select * from reward_cards")).length, 3);
  assert.equal((await as(r1, "select * from reward_cards")).length, 0);
  assert.equal((await as(r1, "select * from reward_packs")).length, 0);
  await assert.rejects(as(r1, "insert into user_rewards(user_id,pack_id) values ($1,'founding')", [r1]), /permission denied/);
  await pool.query("delete from user_rewards where user_id=$1", [owner]);
  assert.equal((await as(owner, "select * from reward_cards")).length, 0);
  console.log("PASS private rewards, self-grant prevention and revocation");
  const first = {handle:"p"+owner.slice(0,8)};
  const second = {handle:"p"+r1.slice(0,8)};
  const contacts = async u => (await action(u,"home")).contacts;
  await assert.rejects(action(owner,"friend_send",first), /own handle/);
  await assert.rejects(action(owner,"friend_send",{handle:"nobody"}), /No spotter/);
  await action(owner,"friend_send",{handle:" @"+second.handle.toUpperCase()+" "});
  await action(owner,"friend_send",second);
  assert.deepEqual(await contacts(owner), [{...second,status:"sent"}]);
  assert.deepEqual(await contacts(r1), [{...first,status:"incoming"}]);
  assert.deepEqual(await contacts(r2), []);
  await assert.rejects(action(owner,"friend_accept",second),/changed/);
  await action(r1,"friend_decline",first);
  await action(owner,"friend_send",second);
  await action(owner,"friend_cancel",second);
  assert.deepEqual(await contacts(r1), []);
  await action(owner,"friend_send",second);
  await action(r1,"friend_accept",first);
  assert.deepEqual(await contacts(r1), [{...first,status:"friends"}]);
  assert.deepEqual(await contacts(owner), [{...second,status:"friends"}]);
  await action(r1,"friend_remove",first);
  assert.deepEqual(await contacts(owner), []);
  console.log("PASS two-way friend lifecycle and third-party isolation");
  await pool.query("select airdex.week(now())");
  const home=(u,airport)=>as(u,"update users set home_airport=$1 where id=$2 returning home_airport",[airport,u]);
  const localQuests=u=>as(u,"select * from weekly_challenges where airport_icao='LEMG'");
  assert.equal((await localQuests(owner)).length,0);
  assert.equal((await home(owner,"EFHK"))[0].home_airport,"EFHK");
  await home(r1,"LEMG");
  assert.equal((await localQuests(owner)).length,0);
  assert.ok((await localQuests(r1)).length);
  assert.equal((await as(owner,"update users set home_airport='LEMG' where id=$1 returning *",[r1])).length,0);
  await assert.rejects(as(owner,"update users set xp=5000"),/permission denied/);
  await assert.rejects(home(owner,"XXXX"),/foreign key/);
  console.log("PASS account region isolation, airport quest visibility and XP protection");
  const payload = {
    id,
    airport: "LEMG",
    type: "B738",
    photo: "a",
    thumb: "b",
    captured: new Date().toISOString(),
    confidence: 0.6,
    candidates: [],
    note: "ambiguous",
    fingerprint: id,
    visual: "1".repeat(64),
  };
  const ingest = async (d) =>
    (await pool.query("select public.airdex_ingest($1,$2) x", [owner, d]))
      .rows[0].x;
  assert.equal((await ingest(payload)).status, "pending_review");
  assert.equal(
    (
      await ingest({
        ...payload,
        id: randomUUID(),
        fingerprint: "near",
        visual: "1".repeat(63) + "0",
      })
    ).duplicate,
    true,
  );
  await assert.rejects(as(owner, "update public.users set xp=9999"));
  await assert.rejects(
    as(owner, "select public.airdex_ingest($1,$2)", [owner, payload]),
  );
  await pool.query(
    "insert into storage.objects values('a','spotting-photos'),('b','spotting-photos')",
  );
  assert.equal(
    (await as(r1, "select * from storage.objects where name='a'")).length,
    0,
  );
  assert(
    (await as(r1, "select * from storage.objects where name='b'")).length > 0,
  );
  await assert.rejects(
    as(owner, "insert into storage.objects values($1,'card-exports')", [
      owner + "/" + id + "/test.png",
    ]),
  );
  const vote = { id, decision: "verified" };
  await assert.rejects(action(owner, "review", vote), /Self-review/);
  await action(r1, "review", { id, decision: "info", reason: "check tail" });
  await as(owner, "select public.airdex_reply($1,'tail confirmed')", [id]);
  await assert.rejects(
    as(owner, "select public.airdex_reply($1,'again')", [id]),
  );
  assert.deepEqual(await action(owner, "board"), []);
  const results = await Promise.allSettled(
    [r1, r2].map((r) => action(r, "review", vote)),
  );
  assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal((await as(owner, "select icao_hex from catches where id=$1",[id]))[0].icao_hex,null);
  assert.match(
    results.find((x) => x.status === "rejected").reason.message,
    /already decided/,
  );
  assert.equal((await action(owner, "board"))[0].xp, 50);
  assert.equal(
    (await as(owner, "select max(progress) p from challenge_progress"))[0].p,
    1,
  );
  assert.equal(
    (await as(r1, "select id from catches where id=$1", [id])).length,
    0,
  );
  await as(owner, "insert into storage.objects values($1,'card-exports')", [
    owner + "/" + id + "/test.png",
  ]);
  await action(owner, "export", {
    ids: [id],
    format: "png",
    path: owner + "/" + id + "/test.png",
  });
  await pool.query("select airdex.reverse_decision($1,$2,'test reversal')", [
    id,
    r1,
  ]);
  assert.deepEqual(await action(owner, "board"), []);
  await action(r2, "review", { id, decision: "rejected", reason: "incorrect" });
  await assert.rejects(action(r1, "review", vote), /already decided/);
  const auto = await ingest({
    ...payload,
    id: randomUUID(),
    fingerprint: "auto",
    visual: "0".repeat(64),
    eligible: true,
    confidence: 0.98,
    candidates: [{ hex: "aabb11", id: "1", delta: 2, km: 1, type: "B738" }],
  });
  assert.equal(auto.points, 50);
  assert.equal(
    (await as(owner, "select count(*) n from catch_reviews"))[0].n,
    "5",
  );
  await action(owner, "create", { name: "Spotters" });
  const club = (await as(owner, "select * from communities"))[0];
  await assert.rejects(action(r1, "board", { group: club.id }), /Members/);
  await action(r1, "join", { code: club.invite_code });
  assert.equal((await action(r1, "board", { group: club.id }))[0].xp, 50);
  await action(r1, "friend", { handle: "p" + owner.slice(0, 8) });
  assert.deepEqual(await action(r1, "board"), []);
  await action(owner, "friend", { handle: "p" + r1.slice(0, 8) });
  assert.equal((await action(r1, "board"))[0].xp, 50);
  const old = await ingest({
    ...payload,
    id: randomUUID(),
    captured: "2026-01-10T12:00:00Z",
    fingerprint: "old",
  });
  await pool.query(
    "update catches set created_at=now()-interval '31 days' where id=$1",
    [old.id],
  );
  assert.equal((await pool.query("select airdex.expire() as n")).rows[0].n, 1);
  await assert.rejects(
    action(r1, "review", { ...vote, id: old.id }),
    /already decided/,
  );
  console.log(
    "PASS concurrent approval, role boundaries, near duplicate, reversal, rejection, auto, club and scoring",
  );
} finally {
  await pool.end();
}
