import {preparePhoto} from "./photo";
import {Spotting} from "./Spotting";
import {suggested} from "./region";
import { Sets } from "./Sets";
import { School } from "./School";
import exifr from "exifr";
import { scanPhoto, tailReader } from "./registration";
import { Airframe } from "./Airframe";
import { Friends } from "./Friends";
import { RewardPack } from "./Rewards";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Camera,
  BookOpen,
  Trophy,
  Layers,
  SlidersHorizontal,
  Search,
  Sparkles,
  ScanLine,
  LogOut,
  Plane,
  ArrowRight,
  MapPin,
  Plus,
  RefreshCw,
  ShieldCheck,
  Check,
  Hourglass,
  ImagePlus,
  UserRound,
  Users,
} from "lucide-react";
import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "./style.css";
import { db } from "./client";
import {
  action,
  load,
  local,
  sample,
  signed,
  tier,
  utc,
  type State,
  type Catch,
} from "./data";
import { Challenges, Studio } from "./social";
import { submission } from "../supabase/functions/ingest/evidence";
import { DateTime } from "luxon";

const tabs = [
  ["Binder", BookOpen],
  ["Capture", Camera],
  ["Ranks", Trophy],
  ["Studio", Layers],
  ["Review", ScanLine],
  ["Friends", Users],
] as const;
const errorMsg = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong. Please retry.";
function Brand() {
  return (
    <div className="brand">
      <img src="/icon.svg" alt="" />
      AirDex
    </div>
  );
}
function Welcome({
  demo,
  profile,
  done,
  exit,
}: {
  demo: () => void;
  profile: boolean;
  done: () => void;
  exit: () => void;
}) {
  const [signup, set] = useState(false),
    [busy, wait] = useState(false),
    [msg, say] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    wait(true);
    say("");
    const f = new FormData(e.currentTarget);
    try {
      if (profile) {
        await action("profile", { handle: f.get("handle") });
        done();
        return;
      }
      const input = {
        email: String(f.get("email")),
        password: String(f.get("password")),
      };
      const { data, error } = signup
        ? await db.auth.signUp(input)
        : await db.auth.signInWithPassword(input);
      if (error) throw error;
      if (!data.session) say("Check your email to confirm, then sign in.");
    } catch (err) {
      say(errorMsg(err));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="landing">
      <div className="scene">
        <Brand />
        <div className="intro">
          <span className="kicker">
            <i /> PLANE SPOTTING LOG
          </span>
          <h1>
            Collect the <br />
            skies<span>.</span>
          </h1>
          <p>
            Photograph a plane, identify the airframe and build a binder of
            verified catches.
          </p>
        </div>
        <div className="coords">AIRDEX　 /　 FIELD LOG</div>
      </div>
      <div className="entry">
        <form onSubmit={submit}>
          <div className="badge">
            <Plane />
          </div>
          <h2>
            {profile
              ? "Pick your handle"
              : signup
                ? "Join AirDex"
                : "Welcome back"}
          </h2>
          <p>
            {profile
              ? "Your handle appears on shared boards."
              : "Your collection travels with you."}
          </p>
          {profile ? (
            <label>
              Handle
              <input
                required
                name="handle"
                pattern="[a-zA-Z0-9_]{3,24}"
                placeholder="skywatcher"
              />
            </label>
          ) : (
            <>
              <label>
                Email
                <input
                  type="email"
                  name="email"
                  required
                  autoComplete="email"
                  placeholder="you@example.com"
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  name="password"
                  minLength={8}
                  required
                  autoComplete={signup ? "new-password" : "current-password"}
                  placeholder="8+ characters"
                />
              </label>
            </>
          )}
          {msg && <p role="status">{msg}</p>}
          <button className="primary" disabled={busy}>
            {busy
              ? "Please wait…"
              : profile
                ? "Start spotting"
                : signup
                  ? "Create account"
                  : "Sign in"}
            <ArrowRight />
          </button>
          {profile ? (
            <button type="button" onClick={exit}>
              Sign out
            </button>
          ) : (
            <>
              <button
                type="button"
                className="text"
                onClick={() => {
                  set(!signup);
                  say("");
                }}
              >
                {signup
                  ? "Already a member? Sign in"
                  : "New here? Create an account"}
              </button>
              <button type="button" className="secondary" onClick={demo}>
                <BookOpen size={18} /> Explore sample binder
              </button>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
export function Photo({ path }: { path: string }) {
  const [src, set] = useState(""),
    [failed, fail] = useState(false);
  useEffect(() => {
    let on = true;
    fail(false);
    set("");
    signed(path)
      .then((x) => on && set(x))
      .catch(() => on && fail(true));
    return () => {
      on = false;
    };
  }, [path]);
  return failed ? (
    <span>Image unavailable</span>
  ) : src ? (
    <img
      loading={path.startsWith("data:") ? "eager" : "lazy"}
      src={src}
      onError={() => fail(true)}
      alt="Aircraft catch"
    />
  ) : (
    <span>Loading…</span>
  );
}
function Evidence({c}:{c:Catch}) {
  const match=c.telemetry_candidates.length===1 ? c.telemetry_candidates[0] : undefined;
  const suggestion=match?.type===c.aircraft_icao && !c.registration && match?.registration;
  return <div className="evidence">
    <b>{c.confidence > 0 ? (c.evidence_note?.startsWith("Type model") ? "Type score" : "Aircraft score")+" · "+Math.floor(c.confidence*100)+"% · Does not prove authenticity" : "No reliable photo score"}</b>
    {c.evidence_note}
    {suggestion && <small>Possible registration {suggestion} from nearby traffic. Needs confirmation.</small>}
  </div>;
}
function Status({ c }: { c: Catch }) {
  return (
    <span className={"pill " + c.status}>
      {c.status === "verified"
        ? "+" + c.points_awarded + " XP"
        : c.status === "pending_review"
          ? "Pending"
          : c.status}
    </span>
  );
}
function App() {
  const [id, identify] = useState<string | null>(null),
    [s, set] = useState<State | null>(),
    [page, go] = useState(0),
    [busy, wait] = useState(false),
    [err, say] = useState(""),
    [rev, refresh] = useState(0),
    [preset, setPreset] = useState(""),
    [selected, select] = useState("");
  const [draft,keep]=useState(false);
  const [session,newSession]=useState(0);
  const reload = () => refresh((n) => n + 1);
  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((event, session) => {
      if(event==="SIGNED_OUT"){keep(false);setPreset("");go(0);set(undefined);}
      if (event !== "TOKEN_REFRESHED") identify(session?.user.id ?? "");
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    let ok = true;
    if (!id) return;
    if (id === "sample") {
      set(sample());
      return;
    }
    wait(true);
    say("");
    load(id)
      .then((x) => {
        if (ok) set(x);
      })
      .catch((e) => {
        if (ok) say(errorMsg(e));
      })
      .finally(() => {
        if (ok) wait(false);
      });
    return () => {
      ok = false;
    };
  }, [id, rev]);
  const awaitingDecision = s?.mine.some(c => c.status === "pending_review");
  useEffect(() => {
    if (!s || s.id === "sample") return;
    const tick = () => {
      if (!document.hidden) reload();
    };
    const job = setInterval(tick, awaitingDecision ? 15000 : 60000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(job);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [s?.id, awaitingDecision]);
  useEffect(() => {
    function openCard() {
      if (!s || !location.hash.startsWith("#catch/")) return;
      const cid = location.hash.slice(7);
      if (s.mine.some((c) => c.id === cid && c.status === "verified")) {
        select(cid);
        go(3);
      } else say("Catch unavailable for this account.");
      history.replaceState(null, "", location.href.split("#")[0]);
    }
    openCard();
    window.addEventListener("hashchange",openCard);
    return () => window.removeEventListener("hashchange",openCard);
  }, [s]);
  function exit() {
    if (id !== "sample") void db.auth.signOut({ scope: "local" });
    keep(false);
    identify("");
    set(undefined);
    go(0);
    select("");
    say("");
    wait(false);
  }
  if (id === null) return <main>Opening AirDex…</main>;
  if (!id || s === null)
    return (
      <Welcome
        demo={() => identify("sample")}
        profile={!!id}
        done={() => {
          set(undefined);
          reload();
        }}
        exit={exit}
      />
    );
  if (!s || s.id !== id)
    return (
      <main>
        {err || "Loading collection…"}
        {err && (
          <>
            <button onClick={reload}>Retry</button>
            <button onClick={exit}>Sign out</button>
          </>
        )}
      </main>
    );
  const preview = s.id === "sample";
  function change(i: number) {
    if(i!==1 && !draft) setPreset("");
    go(i);
    window.scrollTo(0, 0);
  }
  function studio(cid: string) {
    select(cid);
    change(3);
  }
  return (
    <div className="shell">
      <aside>
        <Brand />
        <nav>
          {tabs.map(([title, Icon], i) =>
            i === 4 && !s.reviewer ? null : (
              <button
                key={i}
                className={page === i ? "active" : ""}
                onClick={() => change(i)}
              >
                <Icon />
                {title}
                {i === 5 && s.requests?.length > 0 && <b>{s.requests.length}</b>}
                {i === 4 && s.queue.length > 0 && <b>{s.queue.length}</b>}
              </button>
            ),
          )}
        </nav>
        <div className="account">
          <UserRound />
          <div>
            @{s.profile.handle}
            <small>
              {s.profile.rank_tier} · {s.profile.xp} XP
            </small>
          </div>
        </div>
      </aside>
      <main>
        <header>
          <Brand />
          <span className="kicker">
            {preview ? "SAMPLE DATA" : "FIELD LOG"} / 0{page + 1}
          </span>
          <div className="row">
            <strong className="gold">{s.profile.xp} XP</strong>
            <button title="Refresh" disabled={busy} onClick={reload}>
              <RefreshCw className={busy ? "spin" : ""} />
            </button>
            <button title="Sign out" onClick={exit}>
              <LogOut />
            </button>
          </div>
        </header>
        {preview && (
          <div className="notice">
            Sample binder · Demo only
            <button onClick={exit}>
              Sign in <ArrowRight />
            </button>
          </div>
        )}
        {err && (
          <div role="alert">
            {err}
            <button onClick={reload}>Retry</button>
          </div>
        )}
        {(page===1 || draft) && <div hidden={page!==1}>
          <Capture key={s.id+session} visible={page===1} keep={keep} preset={preset} s={s} reload={reload} finish={() => {keep(false);setPreset("");newSession(v=>v+1);change(0)}} />
        </div>}
        {draft && page!==1 && <button className="secondary" onClick={()=>change(1)}>Return to catch</button>}
        {page === 0 ? (
          <Binder
            reload={reload}
            s={s}
            capture={(code = "") => {if(!draft)setPreset(code);change(1)}}
            studio={studio}
          />
        ) : page === 1 ? null : page === 2 ? (
          <Challenges s={s} reload={reload} />
        ) : page === 3 ? (
          <Studio key={selected} s={s} initial={selected} />
        ) : page === 5 ? (
          <Friends s={s} reload={reload} />
        ) : (
          <Review
            s={s}
            reload={reload}
            preview={(cid) =>
              set({ ...s, queue: s.queue.filter((c) => c.id !== cid) })
            }
          />
        )}
      </main>
    </div>
  );
}
function Binder({
  s,
  capture,
  studio,
  reload,
}: {
  reload: () => void;
  s: State;
  capture: (code?:string) => void;
  studio: (id: string) => void;
}) {
  const [port, P] = useState(""),
    [rarity, R] = useState(""),
    [search, Q] = useState(""),
    [air, L] = useState(""),
    [unseen,inspect] = useState(""),
    [showFilters,setShowFilters] = useState(false),
    [shelf, H] = useState("Collection"),
    [detail, D] = useState("");
  const catches = s.mine.filter(
    (c) =>
      (!port || c.airport_icao === port) && (!air || c.airline_icao === air),
  );
  const verified = catches.filter((c) => c.status === "verified");
  const verifiedCount = s.mine.filter(c=>c.status==="verified").length;
  const pending = s.mine.filter((c) => c.status === "pending_review").length;
  const spotted=new Set(s.mine.filter(c=>c.status==="collected" || c.status==="verified").map(c=>c.aircraft_icao));
  const types = s.types.filter(
    (t) =>
      (!rarity || rarity === t.rarity_tier) &&
      (t.icao + " " + t.family).toLowerCase().includes(search.toLowerCase()),
  );
  types.sort((a,b)=>Number(spotted.has(b.icao))-Number(spotted.has(a.icao)));
  const filtered = catches.filter(
    (c) =>
      types.some((t) => t.icao === c.aircraft_icao) &&
      (shelf === "All catches" || c.status === "pending_review"),
  );
  const guide = s.types.find(t => t.icao===unseen);
  const open = s.mine.find((c) => c.id === detail);
  return (
    <>
      <section className="dexTop">
        <div>
          <h1>My binder</h1>
          <span><b>{spotted.size} / {s.types.length}</b> types logged · {verifiedCount} verified</span>
        </div>
        <button className="primary" onClick={()=>capture()}><Plus/> Log a catch</button>
        <progress aria-label="Logged types" value={spotted.size} max={s.types.length || 1}/>
      </section>
      <Spotting s={s} capture={capture} reload={reload}/>
      <School key={s.id} user={s.id} types={s.types}/>
      <div className="packStrip">
      {s.rewards === null
        ? <p role="status">Rewards unavailable. Tap Refresh to try again.</p>
        : s.rewards.map(pack => <RewardPack key={pack.id} pack={pack} />)}
      </div>
      <div className="tabs dexTabs">
        {["Collection", "Sets", "In review", "All catches"].map((title) => (
          <button
            key={title}
            className={shelf === title ? "on" : ""}
            onClick={() => H(title)}
          >
            {title}
            {title === "In review" && <b>{pending}</b>}
          </button>
        ))}
      </div>
      {shelf==="Sets" ? <Sets s={s} capture={capture} open={D}/> : <>
      <div className="findPlane"><Search size={16}/>
        <input
          placeholder="Find aircraft"
          aria-label="Aircraft type"
          value={search}
          onChange={(e) => Q(e.target.value)}
        />
        <button className="secondary" aria-expanded={showFilters} onClick={()=>setShowFilters(!showFilters)}>
          <SlidersHorizontal /> Filters {[rarity,air,port].filter(Boolean).length || ""}
        </button>
      </div>
      <div className="filters catalogFilters" hidden={!showFilters}>
        <select
          aria-label="Rarity"
          value={rarity}
          onChange={(e) => R(e.target.value)}
        >
          <option value="">All rarities</option>
          {Object.keys(tier).map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select
          aria-label="Airline"
          value={air}
          onChange={(e) => L(e.target.value)}
        >
          <option value="">All airlines</option>
          {[...new Set(s.mine.map((c) => c.airline_icao).filter(Boolean))].map(
            (t) => (
              <option key={t}>{t}</option>
            ),
          )}
        </select>
        <select
          aria-label="Airport"
          value={port}
          onChange={(e) => P(e.target.value)}
        >
          <option value="">All airports</option>
          {s.airports.map((a) => (
            <option key={a.icao} value={a.icao}>
              {a.iata} · {a.icao}
            </option>
          ))}
        </select>
      </div>
      <div className="grid dexGrid">
        {(shelf === "Collection"
          ? types.map((t) => ({
              t,
              c:
                verified.find((c) => c.aircraft_icao === t.icao) ??
                catches.find(c=>c.aircraft_icao===t.icao && c.status==="collected") ??
                catches.find(
                  (c) =>
                    c.aircraft_icao === t.icao && c.status === "pending_review",
                ),
            }))
          : filtered.map((c) => ({
              t: s.types.find((t) => t.icao === c.aircraft_icao)!,
              c,
            }))
        ).map(({ t, c }) => (
          <button
            key={c?.id || t.icao}
            aria-label={t.family+" · "+t.rarity_tier+" · "+(c?.status.replace("_"," ")||"Unseen")}
            onClick={() => c ? D(c.id) : inspect(t.icao)}
            className={"tile " + (!c ? "unseen" : "")}
            style={{ "--rarity": tier[t.rarity_tier] } as React.CSSProperties}
          >
            <div className="art">
              {c ? (
                <Photo path={c.thumb_url} />
              ) : (
                <Airframe code={t.icao} />
              )}
              <span className="dexIndex">#{String(s.types.indexOf(t)+1).padStart(3,"0")}</span>
              <span className="dexStars" title={t.rarity_tier}>{"◆".repeat(Object.keys(tier).indexOf(t.rarity_tier)+1)}</span>
              {c && <Status c={c} />}
            </div>
            <div className="tilebase">
              <div>
                <strong>{t.icao}</strong>
                <small>{t.family}</small>
              </div>
              {(c?.status==="verified" || c?.status==="collected") && <Check size={14}/>}
            </div>
          </button>
        ))}
      </div>
      {(!types.length || (shelf !== "Collection" && !filtered.length)) && (
        <section className="empty">
          <BookOpen />
          <h3>
            {shelf === "In review" ? "No pending catches here" : "No matches"}
          </h3>
          <p>Change your filters or add a new sighting.</p>
        </section>
      )}
      </>}
      {guide && <div className="backdrop" onClick={()=>inspect("")}>
        <section className="box modal fieldGuide" role="dialog" aria-label="Aircraft guide" onClick={e=>e.stopPropagation()}>
          <div className="row"><strong style={{color:tier[guide.rarity_tier]}}><Sparkles size={16}/> {guide.rarity_tier}</strong><button onClick={()=>inspect("")}>Close</button></div>
          <Airframe code={guide.icao}/>
          <h2>{guide.family} · {guide.icao}</h2>
          <p>Photograph this type to fill this slot. A clear shot can unlock it instantly.</p>
          <button className="primary" onClick={()=>capture(guide.icao)}><Camera/> Log a catch</button>
        </section>
      </div>}
      {open && (
        <div className="backdrop" onClick={() => D("")}>
          <section
            className="box modal"
            role="dialog"
            aria-label="Catch details"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="row">
              <Status c={open} />
              <button onClick={() => D("")}>Close</button>
            </div>
            <div className="photo">
              <Photo path={open.photo_url} />
            </div>
            <h2>
              {open.aircraft_icao} · {open.airport_icao}
            </h2>
            <p>
              {open.registration} {open.airline_icao} · {utc(open)}
            </p>
            {open.status === "collected" ? (
              <p>Collected · Counts toward sets and badges. Competitive XP and printing require verification.</p>
            ) : open.status === "verified" ? (
              <button className="primary" onClick={() => studio(open.id)}>
                Open Card Studio
              </button>
            ) : (
              <p>
                {open.rejection_reason ||
                  open.review_note ||
                  "Awaiting review"}{" "}
                · No XP or export until verified.
              </p>
            )}
            {(open.status==="pending_review" || open.status==="collected") && <Evidence c={open}/>}
            {open.status === "pending_review" && open.review_note && (
              <Answer c={open} reload={reload} />
            )}
          </section>
        </div>
      )}
    </>
  );
}
function Capture({
  visible,
  keep,
  preset,
  s,
  reload,
  finish,
}: {
  s: State;
  reload: () => void;
  visible:boolean;
  keep:(value:boolean)=>void;
  preset: string;
  finish: () => void;
}) {
  const [port, P] = useState(suggested(s)?.icao || (s.airports.length===1 || s.id==="sample" ? s.airports[0].icao : "")),
    [photo, set] = useState<File>(),
    [url, U] = useState(""),
    [msg, say] = useState(""),
    [busy, wait] = useState(false),
    [initialReceipt, done] = useState<{
      id: string;
      status: string;
      points: number;
      duplicate: boolean;
    }>();
  const a = s.airports.find((x) => x.icao === port) ?? s.airports[0];
  const [time, T] = useState(""),
    [fold, F] = useState(0);
  useEffect(() => {
    if (!photo) return;
    const u = URL.createObjectURL(photo);
    U(u);
    return () => URL.revokeObjectURL(u);
  }, [photo]);
  const [typeQuery,searchType]=useState("");
  const [model,selectModel]=useState(preset);
  const [cameraTime,setCameraTime]=useState("");
  useEffect(()=>{
    let active=true;
    setCameraTime("");
    if(photo) exifr.parse(photo,{reviveValues:false,translateValues:false,pick:["DateTimeOriginal","OffsetTimeOriginal"]}).then(tags=>{
      if(!active || !tags?.DateTimeOriginal) return;
      const wall=String(tags.DateTimeOriginal).replace(/^(\d{4}):(\d{2}):(\d{2}) /,"$1-$2-$3T");
      const date=DateTime.fromISO(wall+(tags.OffsetTimeOriginal||""),{zone:a.tz_iana});
      if(date.isValid && date.toMillis()<=Date.now()+60000) setCameraTime(date.toFormat("yyyy-MM-dd'T'HH:mm:ss"));
    }).catch(()=>{});
    return ()=>{active=false;};
  },[photo,a.tz_iana]);
  const [reg,setReg] = useState("");
  const [scan,setScan] = useState<string[]>([]);
  const [scanNote,setScanNote] = useState("");
  useEffect(()=>{
    const reader=tailReader();
    if (!reader || !url) return;
    let active=true;
    setScanNote("Reading tail markings on this device…");
    const timer=setTimeout(()=>{
      scanPhoto(url,reader).then(values=>{
        if (!active) return;
        setScan(values);
        setScanNote(values.length ? "Check against your photo, then tap to use" : "No clear registration. Enter it if known.");
      }).catch(()=>{if(active)setScanNote("Scan unavailable. You can enter the registration.");});
    },150);
    return ()=>{active=false;clearTimeout(timer);};
  },[url]);
  const [preparing,prepare]=useState(false);
  const [converted,convertedPhoto]=useState(false);
  async function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || busy || preparing) return;
    e.target.value = "";
    keep(true); prepare(true); say("");
    try {
      const ready=await preparePhoto(file);
      convertedPhoto(ready!==file);
      setScan([]); setScanNote(""); if(photo) setReg("");
      set(ready); F(0);
      T(DateTime.fromMillis(Math.min(file.lastModified || Date.now(), Date.now()))
        .setZone(a.tz_iana).toFormat("yyyy-MM-dd'T'HH:mm:ss"));
    } catch (error){
      say(errorMsg(error)+(photo?" Previous photo kept.":""));
      keep(!!photo);
    } finally { prepare(false); }
  }
  const dt = DateTime.fromISO(time, { zone: a.tz_iana }),
    options = dt.isValid ? dt.getPossibleOffsets() : [];
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || preparing) return;
    if (!port) return say("Choose your airport first.");
    if (!photo) return say("Choose a photo first.");
    wait(true);
    say("");
    try {
      const f = new FormData(e.currentTarget);
      if (
        !dt.isValid ||
        dt.toFormat("yyyy-MM-dd'T'HH:mm") !== time.slice(0, 16)
      )
        throw Error(
          "That airport time does not exist. Check daylight saving time.",
        );
      const metadata = submission.safeParse({
        airport: a.icao,
        captured: (options[fold] ?? dt).toUTC().toISO(),
        type: f.get("type"),
        registration: String(f.get("reg")).trim().toUpperCase() || undefined,
        airline: String(f.get("airline")).trim().toUpperCase() || undefined,
      });
      if (!metadata.success)
        throw Error(
          "Check the registration and three-letter airline code, or leave them blank.",
        );
      const body = new FormData();
      body.append("metadata", JSON.stringify(metadata.data));
      body.append("photo", photo);
      const { data, error } = await db.functions.invoke("ingest", { body, timeout:45000 });
      if (error) {
        const res = await error.context?.json?.().catch(() => null);
        throw Error(res?.error || "Upload unconfirmed. Keep this screen open and retry with the same photo when connected.");
      }
      if (!data?.id || !data?.status) throw Error("No receipt received. Retry with the same photo.");
      done(data);
      reload();
    } catch (err) {
      say(errorMsg(err));
    } finally {
      wait(false);
    }
  }
  useEffect(()=>{
    if(visible && initialReceipt){
      keep(false);
      window.scrollTo(0,0);
    }
  },[visible,initialReceipt,keep]);
  const latest = s.mine.find(c => c.id === initialReceipt?.id);
  const receipt = initialReceipt && latest
    ? {...initialReceipt, status: latest.status, points: latest.points_awarded}
    : initialReceipt;
  if (receipt)
    return (
      <section className="box empty">
        {receipt.status === "collected" ? <Check /> : receipt.status === "verified" ? <ShieldCheck /> : <Hourglass />}
        <h2>
          {receipt.duplicate ? "Already logged · " : ""}
          {receipt.status === "pending_review"
            ? "Queued for review"
            : receipt.status.toUpperCase()}
        </h2>
        {receipt.status === "collected" ?
          <p>Added to your binder, sets and badges. No review needed. Competitive XP requires verification.</p> :
          <p>{receipt.points} XP {receipt.duplicate ? "· No extra credit" : ""}</p>}
        {receipt.status === "pending_review" && <button className="secondary" onClick={reload}>Check status</button>}
        {(latest?.status==="pending_review" || latest?.status==="collected") && <Evidence c={latest}/>}
        {latest?.rejection_reason && <p>{latest.rejection_reason}</p>}
        <button className="primary" onClick={finish}>
          View binder
        </button>
      </section>
    );
  return (
    <>
      <h1>Log a catch</h1>
      <form className="capture" onSubmit={send}>
        <section className="box">
          <label>
            <span>
              <MapPin size={16} /> Airport
            </span>
            <select
              disabled={busy||preparing} required value={port}
              onChange={(e) => {
                P(e.target.value);
                const zone=s.airports.find(x=>x.icao===e.target.value)?.tz_iana;
                if(time && zone) T(dt.setZone(zone).toFormat("yyyy-MM-dd'T'HH:mm:ss"));
                F(0);
              }}
            >
              <option disabled value="">Choose airport</option>
              {s.airports.map((a) => (
                <option key={a.icao} value={a.icao}>
                  {a.iata} · {a.name}
                </option>
              ))}
            </select>
          </label>
          {preparing && <small role="status">Preparing photo…</small>}
          {converted && <small>Using a smaller JPEG copy. Check the capture time before submitting.</small>}
          <div className="drop">
            {url ? (
              <img alt="Selected aircraft" src={url} />
            ) : (
              <>
                <ScanLine size={60} />
                <strong>Frame the whole aircraft</strong>
                <small>Large photos resize on this device</small>
              </>
            )}
          </div>
          <div className="row">
            {["Camera", "Upload"].map((title, i) => (
              <label key={title} className={i ? "secondary" : "primary"}>
                {i ? <ImagePlus /> : <Camera />}
                {title}
                <input
                  type="file"
                  aria-label={title}
                  disabled={busy || preparing}
                  accept={i ? "image/jpeg,image/png,image/heic,image/heif" : "image/jpeg,image/png"}
                  capture={i ? undefined : "environment"}
                  onChange={choose}
                />
              </label>
            ))}
          </div>
        </section>
        <section className="box">
          <label>
            Aircraft type
            <input type="search" aria-label="Search aircraft types" placeholder="Search name or code" value={typeQuery} onChange={e=>{searchType(e.target.value);selectModel("")}}/>
          </label>
          <label>
            Choose aircraft
            <select name="type" required value={model} onChange={e=>selectModel(e.target.value)}>
              <option disabled value="">
                Select type
              </option>
              {s.types.filter(t=>(t.icao+" "+t.family).toLowerCase().includes(typeQuery.trim().toLowerCase())).map((t) => (
                <option value={t.icao} key={t.icao}>
                  {t.icao} · {t.family}
                </option>
              ))}
            </select>
          </label>
          <label>
            Capture time · {a.tz_iana}
            <input
              type="datetime-local"
              value={time}
              step="1"
              required
              onChange={(e) => {
                T(e.target.value);
                F(0);
              }}
            />
          </label>
          {cameraTime && cameraTime!==time && <button className="secondary" type="button" onClick={()=>{T(cameraTime);F(0)}}>Use photo time · {cameraTime.replace("T"," ")}</button>}
          {options.length > 1 && (
            <label>
              Clock change · choose offset
              <select value={fold} onChange={(e) => F(+e.target.value)}>
                {options.map((d, i) => (
                  <option value={i} key={i}>
                    {d.toFormat("ZZ")}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="filters">
            <label>
              Registration
              <input name="reg" placeholder="EC-MXV" value={reg} autoCapitalize="characters" onChange={e=>setReg(e.target.value.toUpperCase())} />
            </label>
            <label>
              Airline ICAO
              <input name="airline" placeholder="IBE" />
            </label>
          </div>
          {scanNote && <div className="scanResult"><small>{scanNote}</small>
            {scan.map(value=><button type="button" className="secondary" aria-pressed={reg===value} key={value} onClick={()=>setReg(value)}>{value}</button>)}
          </div>}
          <p>
            Check the local time before submitting. Private photos may contain
            GPS metadata. Reviewers see the crop and catch details. Only you can
            access the original.
          </p>
          {msg && <div role="alert">{msg}</div>}
          <button disabled={busy || preparing || s.id === "sample"} className="primary">
            {busy
              ? "Checking evidence…"
              : s.id === "sample"
                ? "Sign in to submit"
                : "Submit catch"}
            <ArrowRight />
          </button>
        </section>
      </form>
      {photo && !busy && !preparing && <button onClick={finish}>Discard draft</button>}
    </>
  );
}
function Review({
  s,
  reload,
  preview,
}: {
  s: State;
  reload: () => void;
  preview: (id: string) => void;
}) {
  const [airport, A] = useState(""),
    [age, G] = useState(0),
    [confidence, C] = useState(1);
  const items = s.queue.filter(
    (c) =>
      (!airport || c.airport_icao === airport) &&
      c.confidence <= confidence &&
      Date.now() - Date.parse(c.created_at) >= age * 3600000,
  );
  return (
    <>
      <h1>Review queue</h1>
      <p>Oldest first · Pending catches earn no XP until approved.</p>
      <div className="filters">
        <select aria-label="Review airport" onChange={(e) => A(e.target.value)}>
          <option value="">All airports</option>
          {s.airports.map((a) => (
            <option key={a.icao}>{a.icao}</option>
          ))}
        </select>
        <select aria-label="Age" onChange={(e) => G(+e.target.value)}>
          <option value="0">Any age</option>
          <option value="24">Over 24h</option>
          <option value="72">Over 3 days</option>
        </select>
        <select aria-label="Confidence" onChange={(e) => C(+e.target.value)}>
          <option value="1">All photo scores</option>
          <option value=".95">≤ 95%</option>
          <option value=".6">≤ 60% or unscored</option>
        </select>
      </div>
      {!items.length && (
        <div className="empty">
          <Check />
          <h2>Queue clear</h2>
          <p>No pending catches match these filters.</p>
        </div>
      )}
      {items.map((c) => (
        <ReviewItem
          key={c.id}
          s={s}
          c={c}
          done={() => (s.id === "sample" ? preview(c.id) : reload())}
        />
      ))}
    </>
  );
}
function ReviewItem({ s, c, done }: { s: State; c: Catch; done: () => void }) {
  const a = s.airports.find((a) => a.icao === c.airport_icao)!;
  const [pick, choose] = useState(-1),
    [type, T] = useState(""),
    [reason, R] = useState(""),
    [err, say] = useState(""),
    [busy, wait] = useState(false);
  const m = c.telemetry_candidates[pick];
  async function decide(decision: string) {
    if (decision !== "verified" && !reason.trim())
      return say("Add a reason or question first.");
    wait(true);
    say("");
    try {
      if (s.id !== "sample")
        await action("review", {
          decision,
          id: c.id,
          candidate: m?.id,
          type:
            type ||
            (s.types.some((t) => t.icao === m?.type)
              ? m?.type
              : c.aircraft_icao),
          reason,
        });
      done();
    } catch (e) {
      say(errorMsg(e));
    } finally {
      wait(false);
    }
  }
  return (
    <section className="box review">
      <div>
        <div className="photo">
          <Photo path={c.thumb_url} />
        </div>
        <h2>
          {a.iata} · {c.aircraft_icao}
        </h2>
        <p>
          Submitted · {c.registration || "No tail number"} {c.airline_icao}{" "}
          <br />
          {utc(c)}
          <br />
          {local(c, a)} (
          {DateTime.fromISO(c.captured_at_utc)
            .setZone(a.tz_iana)
            .toFormat("ZZ")}
          )
        </p>
        <Evidence c={c}/>
        {c.review_note && <p>Requested · {c.review_note}</p>}
        {c.reply && <p>Reply · {c.reply}</p>}
      </div>
      <div>
        <h3>ADS-B matches</h3>
        {!c.telemetry_candidates.length && (
          <p>
            No matching frame. Confirm manually only with adequate evidence.
          </p>
        )}
        {!!c.telemetry_candidates.length && <button className={"choice " + (pick===-1?"on":"")} onClick={()=>{choose(-1);T("")}}>Use submitted details</button>}
        {c.telemetry_candidates.map((x, i) => (
          <button
            className={"choice " + (i === pick ? "on" : "")}
            key={x.id}
            onClick={() => {
              choose(i);
              T("");
            }}
          >
            <strong>
              {x.callsign || "Flight"} · {x.type || "Unknown"}
            </strong>
            <small>
              {x.registration || "No registration"} · {x.km} km · {x.delta > 0 ? "+" : ""}
              {x.delta}s
            </small>
          </button>
        ))}
        <div className="filters">
          <label>
            Confirm type
            <select
              value={
                type ||
                (s.types.some((t) => t.icao === m?.type)
                  ? m?.type
                  : c.aircraft_icao)
              }
              onChange={(e) => T(e.target.value)}
            >
              {s.types.map((t) => (
                <option key={t.icao}>{t.icao}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Reason or question
          <input
            maxLength={500}
            value={reason}
            onChange={(e) => R(e.target.value)}
          />
        </label>
        {err && <div role="alert">{err}</div>}
        <div className="row">
          <button
            disabled={busy}
            className="primary"
            onClick={() => decide("verified")}
          >
            Approve
          </button>
          <button
            disabled={busy}
            className="secondary"
            onClick={() => decide("info")}
          >
            Request info
          </button>
          <button
            disabled={busy}
            className="danger"
            onClick={() => decide("rejected")}
          >
            Reject
          </button>
        </div>
      </div>
    </section>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

function Answer({ c, reload }: { c: Catch; reload: () => void }) {
  const [msg, M] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const note = String(new FormData(e.currentTarget).get("note"));
        const { error } = await db.rpc("airdex_reply", { cid: c.id, note });
        M(error?.message || "Reply sent");
        if (!error) reload();
      }}
    >
      {c.reply && <p>Your reply · {c.reply}</p>}
      <label>
        Reply to reviewer
        <input
          name="note"
          maxLength={500}
          required
          placeholder="Add aircraft details"
        />
      </label>
      <button className="secondary">Send reply</button>
      {msg && <p>{msg}</p>}
    </form>
  );
}
