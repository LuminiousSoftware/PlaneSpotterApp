import testURL from "./db-url.mjs";
import pg from "pg";
import fs from "node:fs";
const db = new pg.Client({ connectionString: testURL });
await db.connect();
try {
  await db.query(fs.readFileSync("tests/local.sql", "utf8"));
  for (let i = 0; i < 2; i++)
    for (const file of fs.readdirSync("supabase/migrations").sort())
      await db.query(fs.readFileSync("supabase/migrations/" + file, "utf8"));
  console.log("Applied twice");
} finally {
  await db.end();
}
