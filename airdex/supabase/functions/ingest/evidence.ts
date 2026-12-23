import { z } from "zod";
import { DateTime } from "luxon";

export const submission = z
  .object({
    airport: z.string().regex(/^[A-Z]{4}$/),
    type: z.string().regex(/^[A-Z0-9]{2,4}$/),
    captured: z.string().datetime({ offset: true }),
    registration: z
      .string()
      .regex(/^[A-Z0-9-]{2,14}$/)
      .optional(),
    airline: z
      .string()
      .regex(/^[A-Z]{3}$/)
      .optional(),
    hex: z
      .string()
      .regex(/^[a-f0-9]{6}$/)
      .optional(),
  })
  .strict();
export const detection = z.object({
  type: z.string(),
  confidence: z.number().min(0).max(1),
  ambiguous: z.boolean(),
});
export type Port = { icao: string; lat: number; lon: number; tz_iana: string };
export function localTime(stamp: string, zone: string, offset?: string) {
  const wall = stamp.trim().replace(/^(\d{4}):(\d\d):(\d\d) /, "$1-$2-$3T");
  const local = DateTime.fromISO(wall, { zone });
  if (!local.isValid || local.toFormat("yyyy-MM-dd'T'HH:mm:ss") !== wall)
    return null;
  const options = local
    .getPossibleOffsets()
    .filter((d) => !offset || d.toFormat("ZZ") === offset);
  return options.length === 1 ? options[0].toUTC().toMillis() : null;
}
function km(a: Port, lat: number, lon: number) {
  const rad = Math.PI / 180;
  return (
    12742 *
    Math.asin(
      Math.min(
        1,
        Math.sqrt(
          Math.sin(((lat - a.lat) * rad) / 2) ** 2 +
            Math.cos(lat * rad) *
              Math.cos(a.lat * rad) *
              Math.sin(((lon - a.lon) * rad) / 2) ** 2,
        ),
      ),
    )
  );
}
const row = z.object({
  hex: z.string().regex(/^[a-f0-9]{6}$/i),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  seen_pos: z.number().nonnegative(),
  r: z.string().optional(),
  t: z.string().optional(),
  flight: z.string().optional(),
});
export function match(
  a: Port,
  capture: number,
  feed: { now: number; ac?: unknown[]; aircraft?: unknown[] },
) {
  const epoch = feed.now > 1e11 ? feed.now / 1000 : feed.now;
  if (!Number.isFinite(epoch)) return [];
  return (feed.ac ?? feed.aircraft ?? [])
    .flatMap((raw) => {
      const parsed = row.safeParse(raw);
      if (!parsed.success) return [];
      const p = parsed.data,
        dist = km(a, p.lat, p.lon),
        delta = epoch - p.seen_pos - capture / 1000;
      if (dist > 12 || Math.abs(delta) > 45) return [];
      const hex = p.hex.toLowerCase(),
        flight = p.flight?.trim().toUpperCase();
      return [
        {
          hex,
          type: p.t?.trim().toUpperCase() || undefined,
          registration: p.r?.trim().toUpperCase() || undefined,
          airline: flight?.match(/^([A-Z]{3})\d/)?.[1],
          callsign: flight,
          km: +dist.toFixed(2),
          delta: Math.round(delta),
          id: hex + "-" + Math.round(epoch - p.seen_pos),
        },
      ];
    })
    .sort(
      (a, b) => a.km + Math.abs(a.delta) / 10 - b.km - Math.abs(b.delta) / 10,
    );
}
const tail = (value?: string) => value?.replace(/[- ]/g,"").toUpperCase();
type Frames = ReturnType<typeof match>;

// Keep unknown types as potential competitors. Deduplicate feed sightings before
// truncating the reviewer list. Conflicting feed identities cannot auto-verify.
export function shortlist(type:string, frames:Frames) {
  const unique = new Map<string,Frames[number]>();
  for (const f of [...frames].sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta))) {
    const prev = unique.get(f.hex);
    if (!prev) unique.set(f.hex,{...f});
    else if ((prev.type && f.type && prev.type!==f.type) ||
             (prev.registration && f.registration && tail(prev.registration)!==tail(f.registration)) ||
             (prev.callsign && f.callsign && prev.callsign!==f.callsign)) {
      prev.type=undefined;
      prev.registration=undefined;
      prev.callsign=undefined;
      prev.airline=undefined;
      (prev as {conflict?:boolean}).conflict=true;
    }
  }
  const fixes = [...unique.values()];
  const plausible = fixes.filter(f=>!f.type || f.type===type);
  return (plausible.length ? plausible : fixes).slice(0,3);
}

export function evaluate(
  s: z.infer<typeof submission>,
  a: Port,
  exif: Record<string, unknown>,
  ai: z.infer<typeof detection> | null,
  candidates: ReturnType<typeof match>,
  now: number,
  aircraft = 0,
  synthetic = false,
) {
  const time = localTime(
    String(exif.DateTimeOriginal ?? ""),
    a.tz_iana,
    exif.OffsetTimeOriginal as string | undefined,
  );
  const stamp = Date.parse(s.captured);
  const reasons: string[] = [];
  const checks: string[] = [];
  if (
    time === null ||
    Math.abs(time - stamp) > 30000 ||
    Math.abs(now - stamp) > 90000 ||
    Math.abs(now - time) > 90000
  )
    reasons.push(time===null ? "Camera time unavailable" :
      Math.abs(time-stamp)>30000 ? "Camera time differs" : "Outside live tracking window");
  else checks.push("Camera time");
  const { latitude: lat, longitude: lon } = exif;
  if (
    typeof lat !== "number" ||
    typeof lon !== "number" ||
    !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && km(a, lat, lon) <= 8)
  )
    reasons.push("Airport location unconfirmed");
  else checks.push("Airport GPS");
  if (synthetic) reasons.push("AI source label found");
  // A generic aircraft score only helps verify type when a matching tail
  // independently links the photograph's submission to a unique live fix.
  const [m] = candidates;
  if (!ai && aircraft >= .95 && s.registration && tail(s.registration) === tail(m?.registration))
    checks.push("Aircraft image + supplied tail");
  else if (!ai || ai.ambiguous || ai.confidence < 0.95 || ai.type !== s.type)
    reasons.push(!ai ? "Exact type unconfirmed" : ai.type!==s.type ? "Photo type differs" : "Photo needs confirmation");
  else checks.push("Photo type");
  if (
    candidates.length !== 1 ||
    m.type !== s.type ||
    time === null ||
    Math.abs(m.delta + (stamp - time) / 1000) > 45 ||
    (s.hex && s.hex !== m.hex) ||
    (s.registration && tail(s.registration) !== tail(m.registration)) ||
    (s.airline && s.airline !== m.airline)
  )
    reasons.push(candidates.length>1 ? "Multiple possible aircraft" :
      !m ? "No live ADS-B match" :
      s.registration && m.registration && tail(s.registration)!==tail(m.registration) ?
        "Registration differs from ADS-B" : "ADS-B identity or timing unconfirmed");
  else checks.push(m.registration ? "ADS-B "+m.registration : "ADS-B type");
  const photoScore = ai && ai.type===s.type && !ai.ambiguous ? ai.confidence : 0;
  const conflict = ai && (ai.ambiguous || ai.type !== s.type);
  const collect = !synthetic && !conflict && (ai ? photoScore >= .95 : aircraft >= .5);
  const signal = synthetic ? "AI source label found · needs review" :
    !ai ? (collect ? "Aircraft likely · type supplied by spotter" : "Aircraft unclear") : "Type model";
  return {
    collect,
    synthetic,
    confidence: ai ? photoScore : aircraft,
    eligible: !reasons.length,
    note: [signal,checks.length+"/4 checks passed",...checks,...reasons.filter(r=>r!=="AI source label found")].join(" · "),
  };
}
