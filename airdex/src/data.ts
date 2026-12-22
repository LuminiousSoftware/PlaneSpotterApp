import { db } from "./client";
import { DateTime } from "luxon";
export type Airport = {
  icao: string;
  iata: string;
  tz_iana: string;
  name: string;
};
export type Kind = {
  icao: string;
  family: string;
  rarity_tier: string;
  wake_category: string;
};
export type Candidate = {
  id: string;
  callsign?: string;
  hex: string;
  delta: number;
  km: number;
  type?: string;
  registration?: string;
};
export type Catch = {
  id: string;
  user_id: string;
  airport_icao: string;
  aircraft_icao: string;
  registration: string | null;
  icao_hex: string | null;
  airline_icao: string | null;
  photo_url: string;
  thumb_url: string;
  captured_at_utc: string;
  created_at: string;
  status: "verified" | "pending_review" | "rejected" | "expired";
  points_awarded: number;
  confidence: number;
  telemetry_candidates: Candidate[];
  evidence_note: string;
  reply?: string;
  review_note?: string;
  rejection_reason?: string;
};
export type Player = {

  handle: string;
  rank_tier: string;
  xp: number;
  n: number;
};
export type Reward = {
  id: string;
  title: string;
  description: string;
  cards: {code: string; name: string; color: string; cue: string}[];
};
export type State = {
  rewards: Reward[] | null;
  id: string;
  profile: Player;
  airports: Airport[];
  types: Kind[];
  mine: Catch[];
  queue: Catch[];
  reviewer: boolean;
  requests: string[];
  badges?: string[];
  contacts?: {handle:string; status:"incoming"|"friends"|"sent"}[];
  clubs: { name: string; id: string; invite_code: string }[];
  weeks: {
    id: string;
    title: string;
    target: number;
    ends_at: string;
    progress: number;
  }[];
};
export const tier: Record<string, string> = {
  Common: "#88b7cd",
  Rare: "#60debd",
  Epic: "#ba99ff",
  Legendary: "#ffb448",
};
export const local = (c: Catch, a: Airport) =>
  DateTime.fromISO(c.captured_at_utc)
    .setZone(a.tz_iana)
    .toFormat("dd LLL yyyy · HH:mm ZZZZ");
export const utc = (c: Catch) =>
  DateTime.fromISO(c.captured_at_utc)
    .toUTC()
    .toFormat("dd LLL yyyy · HH:mm 'UTC'");
export function unwrap<T>(res: {
  data: T | null;
  error: { message: string } | null;
}) {
  if (res.error) throw new Error(res.error.message);
  return res.data!;
}
export async function action(op: string, d: Record<string, unknown> = {}) {
  return unwrap(await db.rpc("airdex_action", { op, d }));
}
export async function signed(path: string) {
  if (path.startsWith("/") || path.startsWith("data:image/jpeg;base64,")) return path;
  return unwrap(
    await db.storage.from("spotting-photos").createSignedUrl(path, 600),
  ).signedUrl;
}
async function rows(table: string, filters: Record<string, string> = {}) {
  const result: any[] = [];
  for (let i = 0; ; i += 500) {
    const page = unwrap(
      await db
        .from(table)
        .select("*")
        .match(filters)
        .order(
          ["airports", "aircraft_types"].includes(table)
            ? "icao"
            : table === "challenge_progress"
              ? "challenge_id"
              : "id",
        )
        .range(i, i + 499),
    );
    result.push(...page);
    if (page.length < 500) return result;
  }
}
export async function load(id: string): Promise<State | null> {
  const profile = unwrap(
    await db.from("users").select("*").eq("id", id).maybeSingle(),
  );
  if (!profile) return null;
  const home = await action("home");
  const [airports, types, mine, queue, clubs, challenges, progress, rewards] =
    await Promise.all([
      rows("airports"),
      rows("aircraft_types"),
      rows("catches", { user_id: id }),
      home.reviewer ? rows("catches", { status: "pending_review" }) : [],
      rows("communities"),
      rows("weekly_challenges"),
      rows("challenge_progress"),
      db.from("reward_packs")
        .select("id,title,description,cards:reward_cards(code,name,color,cue,position)")
        .order("id")
        .order("position", { referencedTable: "reward_cards" })
        .then(({data, error}) => error ? null : data),
    ]);
  const weeks = challenges
    .filter(
      (w) =>
        Date.parse(w.starts_at) <= Date.now() &&
        Date.parse(w.ends_at) > Date.now(),
    )
    .map((w) => ({
      ...w,
      progress: progress.find((p) => p.challenge_id === w.id)?.progress ?? 0,
    }));
  return {
    id,
    profile,
    rewards,
    airports,
    types,
    mine: mine.sort((a, b) => b.created_at.localeCompare(a.created_at)),
    queue: queue
      .filter((c) => c.user_id !== id)
      .sort((a, b) => a.created_at.localeCompare(b.created_at)),
    clubs,
    weeks,
    ...home,
  };
}
export function sample(): State {
  const cards = [
  ["A388", "Airbus A380", "#ffba55", "Look for two rows of windows along the full fuselage and four engines under the wings."],
  ["B744", "Boeing 747-400", "#76dfcb", "Look for a short upper deck behind the cockpit, four engines and upright winglets on most variants."],
  ["B789", "Boeing 787-9", "#9ebeff", "Look for two engines with sawtooth edges at the rear and long, swept wingtips. Check the registration to confirm the variant."],
];
  const airports = [
    {
      icao: "LEMG",
      iata: "AGP",
      tz_iana: "Europe/Madrid",
      name: "Málaga–Costa del Sol",
    },
    {
      icao: "EGLL",
      iata: "LHR",
      tz_iana: "Europe/London",
      name: "London Heathrow",
    },
  ];
  const types = [
    ["A359", "Airbus A350-900", "Epic"],
    ["B738", "Boeing 737-800", "Common"],
    ["A320", "Airbus A320", "Common"],
    ["A388", "Airbus A380", "Legendary"],
    ["B789", "Boeing 787-9", "Rare"],
    ["A319", "Airbus A319", "Common"],
  ].map(([icao, family, rarity_tier]) => ({
    icao,
    family,
    rarity_tier,
    wake_category: "M",
  }));
  const mine: Catch[] = types.slice(0, 3).map((t, i) => {
    const path = ["/jet.jpg", "/liner.jpg", "/runway.jpg"][i],
      time = new Date(Date.now() - (i + 1) * 3600000).toISOString();
    return {
      id: "sample-" + i,
      user_id: "sample",
      airport_icao: airports[i % 2].icao,
      aircraft_icao: t.icao,
      registration: ["EC-DEX", "C-TEST", "D-DEMO"][i],
      icao_hex: "34100" + i,
      airline_icao: ["IBE", "ACA", "DLH"][i],
      photo_url: path,
      thumb_url: path,
      captured_at_utc: time,
      created_at: time,
      status: i === 2 ? "pending_review" : "verified",
      points_awarded: [150, 50, 0][i],
      confidence: 0.73,
      telemetry_candidates: [],
      evidence_note: "Two possible aircraft",
    };
  });
  const queue = [
    {
      ...mine[2],
      id: "sample-q",
      user_id: "other",
      telemetry_candidates: [
        {
          id: "a",
          hex: "abc123",
          callsign: "DLH128",
          type: "A320",
          delta: 4,
          km: 1.2,
        },
        {
          id: "b",
          hex: "abc124",
          callsign: "IBE112",
          type: "A319",
          delta: -12,
          km: 3.1,
        },
      ],
    },
  ];
  return {
    id: "sample",
    rewards: [{
      id: "sample", title: "Sample Spotter", description: "Preview these spotting guides.",
      cards: cards.map(([code,name,color,cue]) => ({code,name,color,cue})),
    }],
    profile: { handle: "skywatch", xp: 200, n: 2, rank_tier: "Cadet" },
    reviewer: true,
    airports,
    types,
    mine,
    queue,
    clubs: [],
    requests: [],
    weeks: [
      {
        id: "a",
        title: "Collect 3 × B738",
        target: 3,
        progress: 1,
        ends_at: DateTime.utc().startOf("week").plus({ weeks: 1 }).toISO()!,
      },
    ],
  };
}
