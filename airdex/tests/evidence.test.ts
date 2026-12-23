import { test } from "node:test";
import assert from "node:assert/strict";
import {
  evaluate,
  match,
  submission,
  localTime,
} from "../supabase/functions/ingest/evidence.ts";
import { layout } from "../src/layout.ts";
const a = {
  icao: "LEMG",
  lat: 36.6749,
  lon: -4.4991,
  tz_iana: "Europe/Madrid",
};
const s = { airport: "LEMG", captured: "2026-07-14T11:00:00Z", type: "B738" };
const now = Date.parse(s.captured);
const exif = {
  DateTimeOriginal: "2026:07:14 13:00:00",
  latitude: a.lat,
  longitude: a.lon,
};
const ai = { type: "B738", confidence: 0.97, ambiguous: false };
const frame = {
  hex: "abc123",
  t: "B738",
  seen_pos: 4,
  lat: a.lat + 0.01,
  lon: a.lon,
};
const candidates = match(a, now, { now, ac: [frame] });
test("Spring gap and fall fold require a real airport-local instant", () => {
  assert.equal(localTime("2026:03:29 02:15:00", a.tz_iana), null);
  const fold = "2026:10:25 02:15:00";
  assert.equal(localTime(fold, a.tz_iana), null);
  assert.equal(
    localTime(fold, a.tz_iana, "+02:00"),
    Date.parse("2026-10-25T00:15:00Z"),
  );
  assert.equal(
    localTime(fold, a.tz_iana, "+01:00"),
    Date.parse("2026-10-25T01:15:00Z"),
  );
  assert.equal(localTime(exif.DateTimeOriginal, a.tz_iana), now);
});
test("Never accept status, XP, confidence or candidates from the client", () => {
  assert(submission.safeParse(s).success);
  for (const field of [
    "status",
    "points_awarded",
    "verified_by",
    "confidence",
    "telemetry_candidates",
  ])
    assert(!submission.safeParse({ ...s, [field]: "verified" }).success);
});
test("Only high confidence with consistent GPS, timestamp and a unique frame qualifies", () => {
  assert.equal(candidates[0].delta, -4);
  assert(evaluate(s, a, exif, ai, candidates, now).eligible);
  for (const e of [
    evaluate(s, a, exif, null, candidates, now),
    evaluate(s, a, exif, { ...ai, confidence: 0.94 }, candidates, now),
    evaluate(s, a, exif, ai, [...candidates, ...candidates], now),
    evaluate(s, a, { ...exif, latitude: 0 }, ai, candidates, now),
    evaluate(
      s,
      a,
      { ...exif, DateTimeOriginal: "2026:07:14 11:00:00" },
      ai,
      candidates,
      now,
    ),
    evaluate(s, a, exif, { ...ai, ambiguous: true }, candidates, now),
  ])
    assert(!e.eligible);
  assert.deepEqual(
    match(a, now, {
      now: now / 1000,
      aircraft: [
        { ...frame, seen_pos: 60 },
        { ...frame, lat: 0 },
      ],
    }),
    [],
  );
});
for (const paper of ["A4", "LETTER"] as const)
  test(paper + " mirrored 3 × 3 with bleed and crop clearance", () => {
    const { width, height, slots } = layout(paper),
      back = layout(paper, true);
    assert.equal(slots.length, 9);
    slots.forEach(({ x, y, w, h, bleed }, i) => {
      assert.equal(w - 2 * bleed, 63);
      assert.equal(h - 2 * bleed, 88);
      assert(x > 0 && y > 0 && x + w < width && y + h < height && bleed >= 1.9);
      assert(Math.abs(width - x - w - back.slots[i].x) < 1e-6);
      assert.equal(y, back.slots[i].y);
      for (const t of slots.slice(i + 1))
        assert(x + w <= t.x + 1e-6 || y >= t.y + h - 1e-6);
    });
  });

import {shortlist} from "../supabase/functions/ingest/evidence.ts";
test("matching considers the full feed, duplicate fixes, conflicting and unidentified traffic",()=>{
  const nearby = Array.from({length:6},(_,i)=>({...candidates[0],hex:"00000"+i,type:"A320"}));
  const one = {...candidates[0],registration:"EC-ABC"};
  const fixes = shortlist(s.type,[...nearby,one,one]);
  assert.equal(fixes.length,1);
  assert(evaluate({...s,registration:"ECABC"},a,exif,ai,fixes,now).eligible);
  assert(!evaluate({...s,registration:"EC-XYZ"},a,exif,ai,fixes,now).eligible);
  for (const other of [{...one,registration:"EC-XYZ"},{...one,hex:"bbb111",type:undefined},{...one,hex:"eee111"}]){
    assert(!evaluate(s,a,exif,ai,shortlist(s.type,[one,other]),now).eligible);
  }
  const noAI=evaluate(s,a,exif,null,fixes,now);
  assert.match(noAI.note,/3\/4 checks passed/);
  assert(!noAI.eligible);
  assert.equal(evaluate(s,a,exif,{...ai,type:"A320"},fixes,now).confidence,0);
});

import { aircraftScore, markedSynthetic } from "../supabase/functions/ingest/aircraft.ts";
test("Untrusted photos can fill sets without bypassing competitive checks",()=>{
  const entry={...s,registration:"EC-ABC"};
  const live=match(a,now,{now,ac:[{...frame,r:"ECABC"}]});
  const personal=evaluate(entry,a,{},null,[],now,.8);
  assert(personal.collect && !personal.eligible);
  assert(!evaluate(entry,a,{},null,[],now,.1).collect);
  assert(!evaluate(entry,a,exif,null,live,now,.8).eligible);
  assert(evaluate(entry,a,exif,null,live,now,.98).eligible);
  assert(!evaluate(s,a,exif,null,live,now,.98).eligible);
  assert(!evaluate({...entry,registration:"ECDEF"},a,exif,null,live,now,.98).eligible);
  const AI=evaluate(entry,a,exif,ai,live,now,.99,true);
  assert(!AI.eligible && !AI.collect);
  assert(!submission.safeParse({...s,collect:true}).success);
  assert(!submission.safeParse({...s,synthetic:false}).success);
  assert(!evaluate(s,a,exif,{...ai,type:"A320"},live,now,.99).collect);
});
test("Flat images and provenance label boundaries",()=>{
  assert.equal(aircraftScore({width:256,height:256,data:new Uint8Array(256*256*3)},3,1),0);
  const sample=new TextEncoder().encode(" ".repeat(65520)+"http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia");
  assert(markedSynthetic(sample));
  assert(!markedSynthetic(new TextEncoder().encode("c2pa.created camera")));
});
