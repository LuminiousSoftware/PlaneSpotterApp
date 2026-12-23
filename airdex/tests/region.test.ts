import { test } from "node:test";
import assert from "node:assert/strict";
import { DateTime } from "luxon";
import { suggested, passport } from "../src/region";
import type { Catch, Player } from "../src/data";
import { nearby } from "../supabase/functions/nearby/traffic";
const hel = {
  name: "Helsinki",
  icao: "EFHK",
  iata: "HEL",
  tz_iana: "Europe/Helsinki",
};
const agp = {
  name: "Málaga",
  icao: "LEMG",
  iata: "AGP",
  tz_iana: "Europe/Madrid",
};
test("Home follows the account across time zones", () => {
  const airports = [agp, { ...hel, icao: "EFET" }, hel];
  assert.equal(
    suggested({ airports, profile: {} as Player }, "Europe/Helsinki"),
    hel,
  );
  assert.equal(
    suggested(
      { airports, profile: { home_airport: "EFHK" } as Player },
      "Europe/Madrid",
    ),
    hel,
  );
});
test("Helsinki Monday midnight, regional streak, repeated tails and trips", () => {
  const shot = (
    airport_icao: string,
    captured_at_utc: string,
    registration: string,
    aircraft_icao = "A320",
    status = "collected",
  ) =>
    ({
      airport_icao,
      captured_at_utc,
      registration,
      aircraft_icao,
      status,
    }) as Catch;
  const now = DateTime.fromISO("2026-07-07T10:00Z");
  assert(now.isValid);
  const photos = [
    shot("EFHK", "2026-07-05T20:59Z", "OH-AAA"),
    shot("EFOU", "2026-07-05T21:00Z", "OH-ABC"),
    shot("EFRO", "2026-07-07T09:00Z", "OHABC", "A321"),
    shot("LEMG", "2026-07-07T08:00Z", "EC-ABC", "B738"),
    shot("EFHK", "2026-07-07T09:50Z", "OH-DEF", "B738", "pending_review"),
  ];
  const result = passport(hel, photos, now);
  assert.deepEqual(
    result.quests.map((q) => q.count),
    [0, 2, 1, 2],
  );
  assert.equal(result.stamps.size, 3);
  assert.equal(result.streak, 3);
  assert.equal(result.total, 2);
  const full = passport(
    hel,
    [
      ...photos,
      shot("EFHK", "2026-07-07T09:50Z", "OH-DEF", "B738", "verified"),
    ],
    now,
  );
  assert.equal(full.sweeps, 1);
  assert.equal(full.stars, 4);
});
test("Nearby traffic expires and distances use nautical miles", () => {
  const now = Date.now();
  const r = { t: "A320", seen_pos: 4, dst: 5, dir: 359, gs: 134.6 };
  const rows = nearby(
    { now, ac: [r, { ...r, dst: 13 }, { ...r, seen_pos: 46 }] },
    now,
  );
  assert.equal(rows.length, 1);
  assert.deepEqual(
    [rows[0].km, rows[0].bearing, rows[0].speed],
    [9.3, "N", 135],
  );
  assert.throws(() => nearby({ now, ac: [r] }, now + 61000));
});
