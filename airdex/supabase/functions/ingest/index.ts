import { aircraftScore, markedSynthetic } from "./aircraft.ts";
import { createClient } from "@supabase/supabase-js";
import exifr from "exifr";
import jpeg from "jpeg-js";
import { decode } from "fast-png";
import {
  submission,
  match,
  shortlist,
  evaluate,
  detection,
  type Port,
} from "./evidence.ts";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers });
const env = (key: string) => Deno.env.get(key)!;
const admin = createClient(
  env("SUPABASE_URL"),
  env("SUPABASE_SERVICE_ROLE_KEY"),
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const bucket = admin.storage.from("spotting-photos");
async function candidates(a: Port, stamp: number) {
  if (Math.abs(Date.now() - stamp) > 180000) return [];
  const urls = [
    "https://api.adsb.lol/v2/point/" + a.lat + "/" + a.lon + "/8",
    "https://opendata.adsb.fi/api/v2/lat/" +
      a.lat +
      "/lon/" +
      a.lon +
      "/dist/8",
  ];
  const frames = await Promise.all(
    urls.map(async (url) => {
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(4000) });
        return r.ok ? match(a, stamp, await r.json()) : [];
      } catch {
        return [];
      }
    }),
  );
  return frames.flat();
}
function crop(raw: Uint8Array, png: boolean, orientation: number) {
  if (png) {
    const d = new DataView(raw.buffer);
    if (d.getUint32(16) * d.getUint32(20) > 14000000 || raw[24] !== 8)
      throw Error();
  }
  const img = png
    ? decode(raw)
    : jpeg.decode(raw, {
        useTArray: true,
        maxMemoryUsageInMB: 150,
        maxResolutionInMP: 14,
      });
  const channels = "channels" in img ? img.channels : 4;
  if (channels < 3 || img.width < 100 || img.height < 100) throw Error();
  const n = 384,
    pixels = new Uint8Array(n * n * 4),
    side = Math.min(img.width, img.height);
  const light = new Float64Array(72);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = orientation === 6 || orientation === 8 ? y : x,
        v = orientation === 6 || orientation === 8 ? x : y;
      const col = orientation === 8 || orientation === 3 ? n - 1 - u : u,
        row = orientation === 6 || orientation === 3 ? n - 1 - v : v;
      const src =
        channels *
        (Math.floor((img.width - side) / 2 + (col * side) / n) +
          img.width * Math.floor((img.height - side) / 2 + (row * side) / n));
      const dest = (x + y * n) * 4;
      for (let k = 0; k < 3; k++) pixels[dest + k] = img.data[src + k];
      pixels[dest + 3] = 255;
      light[Math.floor((y * 8) / n) * 9 + Math.floor((x * 9) / n)] +=
        (pixels[dest] + pixels[dest + 1] + pixels[dest + 2]) /
        Math.ceil(
          ((Math.floor((x * 9) / n) + 1) * n) / 9 -
            Math.ceil((Math.floor((x * 9) / n) * n) / 9),
        );
    }
  let visual = "";
  for (let i = 0; i < 72; i++)
    if (i % 9 !== 8) visual += light[i] > light[i + 1] ? "1" : "0";
  return {
    score: aircraftScore(img, channels, orientation),
    visual,
    small: new Uint8Array(
      jpeg.encode({ data: pixels, width: n, height: n }, 86).data,
    ),
  };
}
Deno.serve(
  env("AIRDEX_TEST_PORT")
    ? { port: Number(env("AIRDEX_TEST_PORT")), hostname: "127.0.0.1" }
    : {},
  async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers });
    if (req.method !== "POST") return reply({ error: "POST required" }, 405);
    const token = req.headers
      .get("authorization")
      ?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return reply({ error: "Sign in required" }, 401);
    const {
      data: { user },
    } = await admin.auth.getUser(token);
    if (!user) return reply({ error: "Session expired" }, 401);
    if (Number(req.headers.get("content-length")) > 8500000)
      return reply({ error: "8 MB maximum" }, 413);
    let input, file, raw, thumb, exif, fingerprint, ai;
    try {
      const form = await req.formData();
      if ([...form.keys()].sort().join(",") !== "metadata,photo") throw Error();
      input = submission.parse(JSON.parse(String(form.get("metadata"))));
      file = form.get("photo");
      if (
        !(file instanceof File) ||
        file.size > 8388608 ||
        file.size < 100 ||
        Date.parse(input.captured) > Date.now() + 60000
      )
        throw Error();
      raw = new Uint8Array(await file.arrayBuffer());
      const png =
        file.type === "image/png" &&
        raw[0] === 137 &&
        raw[1] === 80 &&
        raw[2] === 78 &&
        raw[3] === 71;
      if (
        !png &&
        !(
          file.type === "image/jpeg" &&
          raw[0] === 255 &&
          raw[1] === 216 &&
          raw[2] === 255
        )
      )
        throw Error();
      fingerprint = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", raw)),
        (v) => v.toString(16).padStart(2, "0"),
      ).join("");
      const { data: prediction, error: denied } = await admin.rpc(
        "airdex_inspect",
        { u: user.id, digest: fingerprint },
      );
      if (denied)
        return reply(
          { error: "Finish your profile or wait a minute before retrying." },
          429,
        );
      ai = prediction ? detection.parse(prediction) : null;
      exif =
        (await exifr
          .parse(raw, {
            reviveValues: false,
            translateValues: false,
            gps: true,
          })
          .catch(() => null)) ?? {};
      thumb = crop(raw, png, Number(exif.Orientation));
    } catch {
      return reply(
        {
          error:
            "Check the capture time, codes and JPEG or 8-bit RGB PNG (100 px minimum, up to 8 MB and 14 MP).",
        },
        400,
      );
    }
    const { data: a } = await admin
      .from("airports")
      .select("*")
      .eq("icao", input.airport)
      .single();
    if (!a) return reply({ error: "Unknown airport" }, 400);
    const frames = shortlist(input.type, await candidates(a, Date.parse(input.captured)));
    const evidence = evaluate(input, a, exif, ai, frames, Date.now(), thumb.score, markedSynthetic(raw));
    const id = crypto.randomUUID(),
      base = user.id + "/" + id,
      photo = base + (file.type === "image/jpeg" ? ".jpg" : ".png"),
      preview = base + "-thumb.jpg";
    const paths: string[] = [];
    try {
      for (const [path, bytes, mime] of [
        [photo, raw, file.type],
        [preview, thumb.small, "image/jpeg"],
      ] as const) {
        const { error } = await bucket.upload(path, bytes, {
          contentType: mime,
        });
        if (error) throw error;
        paths.push(path);
      }
      const { data, error } = await admin.rpc("airdex_ingest", {
        u: user.id,
        d: {
          ...input,
          ...evidence,
          candidates: frames,
          id,
          photo,
          thumb: preview,
          visual: thumb.visual,
          fingerprint,
        },
      });
      if (error) {
        await bucket.remove(paths);
        return reply(
          {
            error: error.message.includes("limit")
              ? "Too many uploads. Wait a minute."
              : "Check your profile and aircraft type.",
          },
          error.message.includes("limit") ? 429 : 400,
        );
      }
      if (data.duplicate) await bucket.remove(paths);
      return reply(data);
    } catch {
      if (paths.length === 1) await bucket.remove(paths);
      return reply(
        { error: "Upload interrupted. Retry with the same photo." },
        503,
      );
    }
  },
);
