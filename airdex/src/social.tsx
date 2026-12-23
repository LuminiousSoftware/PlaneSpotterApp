import {Spotting} from "./Spotting";
import { Skyline } from "./Skyline";
import { Badges } from "./Friends";
import {saveFile, exportID, native} from "./platform";
import { useEffect, useState } from "react";
import { ChevronsUp, Trophy, Target, Plane, ScanLine, CalendarDays, Download, RotateCcw, ShieldCheck, Users } from "lucide-react";
import { action, unwrap, type State, type Player } from "./data";
import { db } from "./client";
import type { Paper } from "./layout";

export function Challenges({ s, reload }: { s: State; reload: () => void }) {
  const [panel,setPanel] = useState("Pass");
  const [group, G] = useState(""),
    [board, B] = useState<Player[]>(),
    [msg, M] = useState(""),
    [busy, W] = useState(false);
  const next = [300, 1000, 2500].find((x) => x > s.profile.xp);
  const club = s.clubs.find((c) => c.id === group);
  useEffect(() => {
    let on = true;
    B(undefined);
    if (s.id === "sample") {
      B([s.profile]);
      return;
    }
    action("board", { group })
      .then((data) => {
        if (on) B(data);
      })
      .catch((e) => {
        if (on) {
          M(e.message);
          B([]);
        }
      });
    return () => {
      on = false;
    };
  }, [s, group]);
  async function send(op: string, d: Record<string, string>) {
    W(true);
    M("");
    try {
      await action(op, d);
      M("Club saved.");
      reload();
    } catch (e) {
      M((e as Error).message);
    } finally {
      W(false);
    }
  }
  return (
    <>
      <div className="rankSwitch">
        <h1 className="rankTitle">Ranks</h1>
        <div className="tabs dexTabs">{["Pass","Weekly","Board"].map(name=>
          <button key={name} className={panel===name?"on":""} onClick={()=>setPanel(name)}>{name}</button>)}</div>
      </div>
      <div className="split rankLayout" data-panel={panel}>
        <div>
          <section className="license">
            <Skyline />
            <div className="licenseTop">
              <span><ChevronsUp size={19}/> SPOTTER PASS</span>
              <h2>{s.profile.rank_tier}</h2>
              <strong>@{s.profile.handle}</strong>
            </div>
            <div className="licenseBottom">
              <div className="row">
                <strong>{s.profile.xp.toLocaleString()} XP</strong>
                <span>{next ? (next-s.profile.xp).toLocaleString()+" XP to "+({300:"Observer",1000:"Pilot",2500:"Captain"} as Record<number,string>)[next] : "Highest rank reached"}</span>
              </div>
              <progress aria-label="Rank progress" max={next || s.profile.xp || 1} value={s.profile.xp} />
            </div>
          </section>
          <Spotting s={s} reload={reload}/>
          <Badges s={s}/>
          <section className="missions">
            <h2>Ranked weekly challenges</h2>
            {s.weeks.length ? (
              <small><CalendarDays size={14}/> Resets {new Date(s.weeks[0].ends_at).toLocaleString("en-GB",{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"UTC"})} UTC</small>
            ) : <p>No current challenges.</p>}
            {s.weeks.map((w,index) => {
              const Icon = [Plane,Target,ScanLine][index%3];
              return <div className="mission" key={w.id}>
                <span><Icon size={21}/></span>
                <div>
                  <div className="row"><strong>{w.title}</strong><small>{w.progress} / {w.target}</small></div>
                  <progress aria-label={w.title} value={w.progress} max={w.target} />
                </div>
              </div>;
            })}
          </section>
        </div>
        <div>
          <section className="box">
            <h2><Trophy size={20} className="gold"/> Leaderboard</h2>
            <select
              aria-label="Leaderboard"
              value={group}
              onChange={(e) => G(e.target.value)}
            >
              <option value="">Friends & me</option>
              {s.clubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {club && (
              <label>
                Invite code
                <input
                  readOnly
                  onFocus={(e) => e.target.select()}
                  value={club.invite_code}
                />
              </label>
            )}
            {board === undefined ? (
              <p>Loading ranks…</p>
            ) : !board.length ? (
              <p>No verified catches yet.</p>
            ) : (
              board.map((u, i) => (
                <div className="leader" key={u.handle}>
                  <span>#{i + 1}</span>
                  <div>
                    @{u.handle}
                    <small>
                      {u.rank_tier} · {u.n} verified
                    </small>
                  </div>
                  <strong>{u.xp} XP</strong>
                </div>
              ))
            )}
          </section>
          {!s.id.startsWith("sample") && (
            <section className="box">
              <h2>
                <Users /> Clubs
              </h2>
              {(
                [
                  ["create", "name", "Club name", "Create"],
                  ["join", "code", "Invite code", "Join"],
                ] as const
              ).map(([op, key, placeholder, label]) => (
                <form
                  key={op}
                  className="row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = e.currentTarget;
                    send(op, { [key]: String(new FormData(f).get(key)) });
                    f.reset();
                  }}
                >
                  <input
                    name={key}
                    placeholder={placeholder}
                    aria-label={placeholder}
                    required
                  />
                  <button disabled={busy} className="secondary">
                    {label}
                  </button>
                </form>
              ))}
              {msg && <p role="status">{msg}</p>}
            </section>
          )}
        </div>
      </div>
    </>
  );
}

export function Studio({ s, initial }: { s: State; initial: string }) {
  const verified = s.mine.filter((c) => c.status === "verified");
  const [ids, set] = useState([initial || verified[0]?.id].filter(Boolean)),
    [back, flip] = useState(false),
    [paper, P] = useState<Paper>("A4"),
    [url, U] = useState(""),
    [err, M] = useState(""),
    [busy, W] = useState(false),
    [receipt, R] = useState("");
  const picked = ids.flatMap((id) => verified.filter((c) => c.id === id)),
    first = picked[0];
  useEffect(() => {
    let on = true;
    U("");
    M("");
    R("");
    if (first)
      import("./cards")
        .then((m) => m.card(s, first, back))
        .then((c) => {
          if (on) U(c.toDataURL());
        })
        .catch((e) => {
          if (on) M(e.message);
        });
    return () => {
      on = false;
    };
  }, [first?.id, back]);
  async function download(pdf: boolean) {
    W(true);
    M("");
    R("");
    try {
      const blob = pdf
        ? await (await import("./cards")).sheet(s, picked, paper)
        : await (await fetch(url)).blob();
      const name =
        "AirDex-" +
        first.aircraft_icao +
        "-" +
        (pdf ? paper + ".pdf" : back ? "back.png" : "front.png");
      if (s.id !== "sample") {
        const path =
          s.id + "/" + first.id + "/" + exportID() + "-" + name;
        unwrap(await db.storage.from("card-exports").upload(path, blob));
        await action("export", {
          ids: pdf ? picked.map((x) => x.id) : [first.id],
          format: pdf ? "pdf_3x3" : "png",
          paper: pdf ? paper : null,
          path,
        });
      }
      R(await saveFile(blob, name));
    } catch (e) {
      M((e as Error).message);
    } finally {
      W(false);
    }
  }
  return (
    <>
      <h1>Card Studio</h1>
      {!verified.length ? (
        <section className="empty">
          <ShieldCheck />
          <h2>Verified catches only</h2>
          <p>Your first verified photo will unlock printing.</p>
        </section>
      ) : (
        <div className="split">
          <div className="stage">
            {url ? (
              <img alt={back ? "Card back" : "Card front"} src={url} />
            ) : (
              <p>{first ? "Preparing preview…" : "Choose a catch"}</p>
            )}
            <button
              disabled={!url}
              className="secondary"
              onClick={() => flip(!back)}
            >
              <RotateCcw />
              Show {back ? "front" : "back"}
            </button>
          </div>
          <section className="box">
            <span className="kicker">
              63 × 88 MM　 /　 {picked.length} OF 9
            </span>
            <h2>Print selection</h2>
            <p>
              The first selection is previewed. One card fills a sheet with nine
              copies. Choose up to nine different catches for a mixed sheet.
            </p>
            <div className="choices">
              {verified.map((c) => (
                <label key={c.id} className="choice">
                  <input
                    type="checkbox"
                    checked={ids.includes(c.id)}
                    disabled={
                      busy || (!ids.includes(c.id) && picked.length >= 9)
                    }
                    onChange={() =>
                      set(
                        ids.includes(c.id)
                          ? ids.filter((i) => i !== c.id)
                          : [...ids, c.id],
                      )
                    }
                  />
                  {c.aircraft_icao} · {c.registration || c.airport_icao} ·{" "}
                  {c.captured_at_utc.slice(0, 10)}
                </label>
              ))}
            </div>
            <label>
              Paper size
              <select
                value={paper}
                onChange={(e) => P(e.target.value as Paper)}
              >
                <option>A4</option>
                <option>LETTER</option>
              </select>
            </label>
            <small>
              Print at 100%, double-sided, flip on long edge. Private QR links
              require the owner’s account.
            </small>
            {err && <div role="alert">{err}</div>}
            {receipt && <p role="status">{receipt}</p>}
            <button
              disabled={busy || !url}
              className="primary"
              onClick={() => download(true)}
            >
              <Download />
              {busy ? "Exporting…" : native ? "Share 3 × 3 PDF" : "Download 3 × 3 PDF"}
            </button>
            <button
              className="secondary"
              disabled={busy || !url}
              onClick={() => download(false)}
            >
              Save {back ? "back" : "front"} PNG
            </button>
          </section>
        </div>
      )}
    </>
  );
}
