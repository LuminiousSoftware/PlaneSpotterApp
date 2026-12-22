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
          type: p.t,
          registration: p.r,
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
export function evaluate(
  s: z.infer<typeof submission>,
  a: Port,
  exif: Record<string, unknown>,
  ai: z.infer<typeof detection> | null,
  candidates: ReturnType<typeof match>,
  now: number,
) {
  const time = localTime(
    String(exif.DateTimeOriginal ?? ""),
    a.tz_iana,
    exif.OffsetTimeOriginal as string | undefined,
  );
  const stamp = Date.parse(s.captured);
  const reasons: string[] = [];
  if (
    time === null ||
    Math.abs(time - stamp) > 30000 ||
    Math.abs(now - stamp) > 90000 ||
    Math.abs(now - time) > 90000
  )
    reasons.push("Missing, ambiguous or mismatched capture time");
  const { latitude: lat, longitude: lon } = exif;
  if (
    typeof lat !== "number" ||
    typeof lon !== "number" ||
    !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && km(a, lat, lon) <= 8)
  )
    reasons.push("Airport location unconfirmed");
  if (!ai || ai.ambiguous || ai.confidence < 0.95 || ai.type !== s.type)
    reasons.push(ai ? "Photo needs confirmation" : "Detector unavailable");
  const [m] = candidates;
  if (
    candidates.length !== 1 ||
    m.type !== s.type ||
    time === null ||
    Math.abs(m.delta + (stamp - time) / 1000) > 45 ||
    (s.hex && s.hex !== m.hex) ||
    (s.registration && s.registration !== m.registration) ||
    (s.airline && s.airline !== m.airline)
  )
    reasons.push("No unique matching ADS-B fix");
  return {
    confidence: ai?.confidence ?? 0,
    eligible: !reasons.length,
    note: reasons.join(" · ") || "Photo, location, time and ADS-B agree",
  };
}
