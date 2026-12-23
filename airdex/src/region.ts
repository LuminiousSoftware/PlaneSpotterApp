import { DateTime } from "luxon";
import type { Airport, Catch, State } from "./data";
const countries: Record<string, string> = {
  EF: "Finland",
  LE: "Spain",
  EG: "United Kingdom",
  ED: "Germany",
  EH: "Netherlands",
  LF: "France",
  OM: "United Arab Emirates",
  RJ: "Japan",
  ES: "Sweden",
  EN: "Norway",
  EK: "Denmark",
  EE: "Estonia",
};
export const region = (icao: string) =>
  icao.startsWith("K") ? "United States" : countries[icao.slice(0, 2)] || icao;
export function suggested(
  s: Pick<State, "airports" | "profile">,
  zone = DateTime.local().zoneName,
) {
  return (
    s.airports.find((a) => a.icao === s.profile.home_airport) ??
    s.airports.find(
      (a) =>
        a.icao ===
        (
          { "Europe/Helsinki": "EFHK", "Europe/Madrid": "LEMD" } as Record<
            string,
            string
          >
        )[zone],
    ) ??
    s.airports.find((a) => a.tz_iana === zone)
  );
}
export function passport(home: Airport, shots: Catch[], now = DateTime.now()) {
  const today = now.setZone(home.tz_iana),
    monday = today.startOf("week");
  const local = shots
    .filter(
      (c) =>
        ["collected", "verified"].includes(c.status) &&
        region(c.airport_icao) === region(home.icao),
    )
    .map((c) => ({
      ...c,
      day: DateTime.fromISO(c.captured_at_utc).setZone(home.tz_iana),
    }))
    .filter((c) => c.day.isValid && c.day <= today);
  const days = new Set(local.map((c) => c.day.toISODate()));
  let streak = 0,
    cursor = days.has(today.toISODate()) ? today : today.minus({ days: 1 });
  while (days.has(cursor.toISODate())) {
    streak++;
    cursor = cursor.minus({ days: 1 });
  }
  type Photo = (typeof local)[number];
  const weeks = new Map<number, Photo[]>();
  for (const c of local) {
    const key = c.day.startOf("week").toMillis();
    if (!weeks.has(key)) weeks.set(key, []);
    weeks.get(key)!.push(c);
  }
  function missions(week: Photo[]) {
    const quests = [
      {
        name: "Home runway · " + home.iata,
        count: week.filter((c) => c.airport_icao === home.icao).length,
        goal: 1,
      },
      {
        name: "Three different types",
        count: new Set(week.map((c) => c.aircraft_icao)).size,
        goal: 3,
      },
      {
        name: "Two different tails",
        count: new Set(
          week
            .map((c) => c.registration?.toUpperCase().replace(/[- ]/g, ""))
            .filter(Boolean),
        ).size,
        goal: 2,
      },
      {
        name: "Spot on two days",
        count: new Set(week.map((c) => c.day.toISODate())).size,
        goal: 2,
      },
    ];
    return quests;
  }
  const quests = missions(weeks.get(monday.toMillis()) || []);
  let total = 0,
    sweeps = 0;
  for (const shots of weeks.values()) {
    const complete = missions(shots).filter((q) => q.count >= q.goal).length;
    total += complete;
    if (complete === 4) sweeps++;
  }
  return {
    total,
    sweeps,
    quests,
    streak,
    stamps: new Set(local.map((c) => c.airport_icao)),
    stars: quests.filter((q) => q.count >= q.goal).length,
  };
}
