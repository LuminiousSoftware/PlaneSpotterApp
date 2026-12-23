import { createClient } from "@supabase/supabase-js";
import { nearby } from "./traffic.ts";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers });
const cache = new Map<
  string,
  { time: number; rows: ReturnType<typeof nearby> }
>();
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return reply({}, 405);
  const authorization = req.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return reply({}, 401);
  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false },
    },
  );
  const {
    data: { user },
  } = await db.auth.getUser(authorization.slice(7));
  if (!user) return reply({}, 401);
  const { data: profile } = await db
    .from("users")
    .select("home_airport")
    .eq("id", user.id)
    .single();
  const code = profile?.home_airport;
  if (!code) return reply({}, 400);
  const recent = cache.get(code);
  if (recent && Date.now() - recent.time < 15000)
    return reply({
      code,
      rows: recent.rows.filter((r) => Date.now() - r.at <= 60000),
    });
  const { data: a } = await db
    .from("airports")
    .select("lat,lon")
    .eq("icao", code)
    .single();
  if (!a) return reply({}, 400);
  try {
    const r = await fetch(
      "https://api.adsb.lol/v2/point/" + a.lat + "/" + a.lon + "/12",
      { signal: AbortSignal.timeout(6000) },
    );
    if (!r.ok) throw Error();
    const rows = nearby(await r.json(), Date.now());
    cache.set(code, { time: Date.now(), rows });
    return reply({ code, rows });
  } catch {
    return reply({ error: "Traffic unavailable" }, 503);
  }
});
