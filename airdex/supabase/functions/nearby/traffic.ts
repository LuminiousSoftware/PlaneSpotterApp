export type Sighting = {
  type: string;
  tail: string;
  flight: string;
  km: number;
  alt: number | null;
  at: number;
  speed: number | null;
  bearing: string;
};
export function nearby(feed: any, now: number): Sighting[] {
  const epoch = feed?.now > 1e11 ? feed.now : feed?.now * 1000;
  if (
    !Number.isFinite(epoch) ||
    Math.abs(now - epoch) > 60000 ||
    !Array.isArray(feed.ac)
  )
    throw Error("Stale feed");
  const rows: Sighting[] = [];
  for (const a of feed.ac) {
    if (
      !a ||
      typeof a.t !== "string" ||
      !/^[A-Z0-9]{2,4}$/.test(a.t) ||
      !Number.isFinite(a.dst) ||
      a.dst < 0 ||
      a.dst > 12 ||
      !Number.isFinite(a.seen_pos) ||
      a.seen_pos < 0 ||
      a.seen_pos > 45
    )
      continue;
    const at = epoch - a.seen_pos * 1000;
    if (now - at > 60000) continue;
    rows.push({
      type: a.t,
      tail: typeof a.r === "string" ? a.r.trim().slice(0, 14) : "",
      flight: typeof a.flight === "string" ? a.flight.trim().slice(0, 10) : "",
      km: Math.round(a.dst * 18.52) / 10,
      alt:
        a.alt_baro === "ground"
          ? 0
          : Number.isFinite(a.alt_baro)
            ? a.alt_baro
            : null,
      speed: Number.isFinite(a.gs) && a.gs >= 0 ? Math.round(a.gs) : null,
      bearing:
        Number.isFinite(a.dir) && a.dir >= 0 && a.dir <= 360
          ? ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][
              Math.round(a.dir / 45) % 8
            ]
          : "",
      at,
    });
  }
  return rows.sort((a, b) => a.km - b.km).slice(0, 100);
}
