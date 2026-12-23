import { useEffect, useState } from "react";
import {
  Radar,
  MapPin,
  Star,
  Check,
  Flame,
  ChevronDown,
  Camera,
} from "lucide-react";
import { db } from "./client";
import { type State, tier, unwrap } from "./data";
import { suggested, region, passport } from "./region";
import { Airframe } from "./Airframe";
import type { Sighting } from "../supabase/functions/nearby/traffic";
import "./spotting.css";

export function Spotting({
  s,
  reload,
  capture,
}: {
  s: State;
  reload: () => void;
  capture?: (code?: string) => void;
}) {
  const [, tick] = useState(0);
  useEffect(() => {
    const refresh = () => tick((n) => n + 1);
    const timer = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const home = s.airports.find((a) => a.icao === s.profile.home_airport);
  const [saving, setSaving] = useState(false),
    [error, setError] = useState(false);
  const [panel, show] = useState(capture ? "" : "quests");
  if (s.id === "sample" || !s.airports.length) return null;
  const airports = [...s.airports].sort(
    (a, b) =>
      region(a.icao).localeCompare(region(b.icao)) ||
      a.name.localeCompare(b.name),
  );
  const pick = suggested(s);
  async function save(code: string) {
    setSaving(true);
    setError(false);
    try {
      const result = unwrap<{ home_airport: string }>(
        await db
          .from("users")
          .update({ home_airport: code })
          .eq("id", s.id)
          .select("home_airport")
          .single(),
      );
      if (result.home_airport !== code) throw Error();
      show("quests");
      reload();
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }
  const stats = home && passport(home, s.mine);
  return (
    <section className="spotting">
      <div className="baseLine">
        <MapPin size={19} />
        <label>
          {home ? "HOME REGION" : "CHOOSE YOUR HOME REGION"}
          <select
            aria-label="Home region and airport"
            value={home?.icao || ""}
            disabled={saving}
            onChange={(e) => save(e.target.value)}
          >
            <option disabled value="">
              Select your airport
            </option>
            {airports.map((a) => (
              <option key={a.icao} value={a.icao}>
                {region(a.icao)} · {a.iata} · {a.name}
              </option>
            ))}
          </select>
        </label>
        {stats && (
          <strong>
            <Flame size={16} /> {stats.streak}d
          </strong>
        )}
      </div>
      {!home && (
        <>
          <p>
            Choose your usual airport for regional quests and nearby planes. You
            can still log trips anywhere.
          </p>
          {pick && (
            <button
              className="secondary"
              disabled={saving}
              onClick={() => save(pick.icao)}
            >
              Use {pick.name}
            </button>
          )}
        </>
      )}
      {error && (
        <p role="alert">
          Couldn’t save your region. Check your connection and try again.
        </p>
      )}
      {home && stats && (
        <>
          <div className="spotTabs">
            <button
              aria-expanded={panel === "quests"}
              onClick={() => show(panel === "quests" ? "" : "quests")}
            >
              <Star size={16} /> Quests {stats.stars}/4 <ChevronDown />
            </button>
            {capture && (
              <button
                aria-expanded={panel === "near"}
                onClick={() => show(panel === "near" ? "" : "near")}
              >
                <Radar /> Nearby <ChevronDown />
              </button>
            )}
          </div>
          {panel === "near" && capture && (
            <Traffic key={home.icao} s={s} capture={capture} />
          )}
          {panel === "quests" && (
            <>
              <p>
                {region(home.icao)} · This week · Resets Monday at home midnight
              </p>
              <div className="questGrid">
                {stats.quests.map((q) => (
                  <div
                    key={q.name}
                    className={q.count >= q.goal ? "earned" : ""}
                  >
                    <b>
                      {q.count >= q.goal ? (
                        <Check size={18} />
                      ) : (
                        Math.min(q.goal, q.count) + " / " + q.goal
                      )}
                    </b>
                    {q.name}
                    <progress value={q.count} max={q.goal} />
                  </div>
                ))}
              </div>
              {stats.stars === 4 && (
                <strong className="gold">
                  ★ {region(home.icao)} weekly sweep complete
                </strong>
              )}
              <div className="regionMedals">
                <b>★ {stats.total} stars</b>
                <span>{stats.sweeps} perfect weeks</span>
                <span>{stats.streak} day streak</span>
              </div>
              <details>
                <summary>
                  Airport passport · {stats.stamps.size} /{" "}
                  {
                    airports.filter((a) => region(a.icao) === region(home.icao))
                      .length
                  }
                </summary>
                <div className="stamps">
                  {airports
                    .filter((a) => region(a.icao) === region(home.icao))
                    .map((a) => (
                      <span
                        key={a.icao}
                        className={stats.stamps.has(a.icao) ? "earned" : ""}
                      >
                        {a.iata} {stats.stamps.has(a.icao) ? "✓" : ""}
                      </span>
                    ))}
                </div>
              </details>
              <p>
                Collected and verified photos count. Stars and perfect weeks
                reflect your full history at the selected base and region.
                Ranked XP requires verification.
              </p>
              {capture && (
                <button className="primary" onClick={() => capture()}>
                  <Camera /> Log a sighting
                </button>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}

function Traffic({
  s,
  capture,
}: {
  s: State;
  capture: (code: string) => void;
}) {
  const [rows, update] = useState<Sighting[]>(),
    [failed, fail] = useState(false);
  useEffect(() => {
    let active = true,
      seq = 0;
    async function check() {
      const turn = ++seq;
      if (document.hidden) {
        update(undefined);
        return;
      }
      try {
        const { error, data } = await db.functions.invoke("nearby", {
          body: {},
          timeout: 12000,
        });
        if (!active || seq !== turn) return;
        if (
          error ||
          data?.code !== s.profile.home_airport ||
          !Array.isArray(data.rows)
        )
          throw Error();
        update(
          data.rows.filter(
            (r: Sighting) => Math.abs(Date.now() - r.at) <= 60000,
          ),
        );
        fail(false);
      } catch {
        if (active && seq === turn) {
          fail(true);
          update(undefined);
        }
      }
    }
    check();
    const timer = setInterval(check, 20000);
    const expiry = setInterval(()=>{
      update(current=>current?.some(r=>Date.now()-r.at>60000)
        ? current.filter(r=>Date.now()-r.at<=60000) : current);
    },1000);
    window.addEventListener("online",check);
    document.addEventListener("visibilitychange", check);
    return () => {
      active = false;
      clearInterval(expiry);
      window.removeEventListener("online",check);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [s.profile.home_airport]);
  const owned = new Set(
    s.mine
      .filter((c) => ["verified", "collected"].includes(c.status))
      .map((c) => c.aircraft_icao),
  );
  const [unseen, filter] = useState(false);
  const planes = rows
    ?.map((r) => ({ ...r, kind: s.types.find((t) => t.icao === r.type) }))
    .filter((r) => !unseen || (r.kind && !owned.has(r.type)))
    .sort(
      (a, b) =>
        Number(!!b.kind && !owned.has(b.type)) -
        Number(!!a.kind && !owned.has(a.type)),
    );
  return (
    <div className="radarList">
      <p>
        Reports within 22 km of {s.profile.home_airport} · ADSB.lol · Refreshes
        every 20s. Tap a type to log a photo. Check the tail visually.
      </p>
      <button
        className="newOnly"
        aria-pressed={unseen}
        onClick={() => filter(!unseen)}
      >
        {unseen
          ? "✓ New types only · Show all"
          : "Show only types missing from my binder"}
      </button>
      {!planes ? (
        <p role="status">
          {failed
            ? "Traffic unavailable. Retrying…"
            : "Scanning nearby traffic…"}
        </p>
      ) : !planes.length ? (
        <p>
          {unseen
            ? "No new types in range right now."
            : "No recent aircraft reports."}
        </p>
      ) : (
        planes.map((r, i) => (
          <button
            key={r.tail + "-" + r.flight + "-" + r.type + i}
            disabled={!r.kind}
            onClick={() => capture(r.type)}
          >
            <span style={{ color: tier[r.kind?.rarity_tier || "Common"] }}>
              <Airframe code={r.type} />
            </span>
            <div>
              <b>
                {r.type} {r.kind && !owned.has(r.type) && <em>NEW</em>}
              </b>
              <small>
                {r.flight || r.kind?.family || "Unknown"} ·{" "}
                {r.tail || "No tail"}
              </small>
            </div>
            <div>
              <b>
                {r.km} km {r.bearing}
              </b>
              <small>
                {r.alt === 0
                  ? "Ground"
                  : r.alt === null
                    ? "—"
                    : r.alt.toLocaleString() + " ft"}
                {r.speed != null && " · " + r.speed + " kt"}
              </small>
            </div>
          </button>
        ))
      )}
    </div>
  );
}
