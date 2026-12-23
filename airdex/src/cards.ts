import {cardLink} from "./platform";
import QRCode from "qrcode";
import { PDFDocument, rgb } from "pdf-lib";
import { layout, mm, type Paper } from "./layout";
import { local, signed, tier, utc, type State, type Catch } from "./data";
function image(url: string) {
  const img = new Image();
  if (url.startsWith("https:")) img.crossOrigin = "anonymous";
  img.src = url;
  return img.decode().then(() => img);
}
export async function card(s: State, c: Catch, back: boolean) {
  if (c.status !== "verified") throw Error("Verified catches only");
  const a = s.airports.find((x) => x.icao === c.airport_icao)!,
    t = s.types.find((x) => x.icao === c.aircraft_icao)!;
  const accent = tier[t.rarity_tier],
    el = document.createElement("canvas");
  el.width = 756;
  el.height = 1056;
  const ctx = el.getContext("2d")!;
  await document.fonts.ready;
  function text(txt: string, y: number, size: number, color = "#fff", x = 56) {
    ctx.fillStyle = color;
    ctx.font = "bold " + size + 'px "Space Grotesk Variable", sans-serif';
    ctx.fillText(txt, x, y, 650);
  }
  ctx.fillStyle = "#0c1927";
  ctx.fillRect(0, 0, 756, 1056);
  if (!back) {
    const img = await image(await signed(c.photo_url));
    const scale = Math.max(756 / img.width, 680 / img.height);
    ctx.drawImage(
      img,
      (756 - img.width * scale) / 2,
      (680 - img.height * scale) / 2,
      img.width * scale,
      img.height * scale,
    );
    const gradient = ctx.createLinearGradient(0, 0, 0, 710);
    gradient.addColorStop(0, "#06101bc9");
    gradient.addColorStop(0.42, "#06101b00");
    gradient.addColorStop(1, "#0c1927");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 756, 1056);
    text(t.icao, 700, 128);
    text(t.family, 772, 42);
    ctx.fillStyle = accent;
    ctx.fillRect(55, 820, 142, 66);
    text(c.airline_icao || "—", 867, 38, "#081420", 86);
    text(c.registration || "Unknown registration", 867, 36, "white", 226);
    text(
      a.iata + "   /   " + a.icao + "     ·     " + utc(c).slice(0, 11),
      974,
      29,
      accent,
    );
  } else {
    text(t.icao + "    /    " + a.icao, 212, 68);
    [
      c.registration || "Registration unavailable",
      "Airline   " + (c.airline_icao || "Unknown"),
      a.name,
      utc(c),
      local(c, a),
    ].forEach((v, i) => text(v, 300 + i * 65, 34));
    const url = cardLink(c.id);
    const code = await image(
      await QRCode.toDataURL(url, { width: 250, margin: 4 }),
    );
    ctx.drawImage(code, 54, 660, 250, 250);
    text("VERIFIED", 742, 47, accent, 340);
    text("+" + c.points_awarded + " XP", 805, 36, "white", 340);
    text("@" + s.profile.handle, 968, 31);
  }
  ctx.strokeStyle = accent;
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, 738, 1038);
  text("AirDex", 96, 48);
  text(t.rarity_tier.toUpperCase(), 93, 27, accent, 497);
  if (s.id === "sample") {
    ctx.save();
    ctx.translate(380, 530);
    ctx.rotate(-0.5);
    ctx.textAlign = "center";
    text("DEMO", 0, 120, "#ffffffaa", 0);
    ctx.restore();
  }
  return el;
}
export async function sheet(s: State, catches: Catch[], paper: Paper) {
  if (!catches.length || catches.length > 9) throw Error("Choose 1–9 catches");
  const pdf = await PDFDocument.create();
  for (const back of [false, true]) {
    const { width, height, slots } = layout(paper, back);
    const page = pdf.addPage([width * mm, height * mm]);
    const cache = new Map<string, Awaited<ReturnType<typeof pdf.embedJpg>>>();
    for (const [i, c] of (catches.length === 1
      ? Array<Catch>(9).fill(catches[0])
      : catches
    ).entries()) {
      const { x, y, w, h, bleed: b } = slots[i];
      if (!cache.has(c.id))
        cache.set(
          c.id,
          await pdf.embedJpg(
            (await card(s, c, back)).toDataURL("image/jpeg", 0.95),
          ),
        );
      const [r, g, blue] = tier[
        s.types.find((t) => t.icao === c.aircraft_icao)!.rarity_tier
      ]
        .slice(1)
        .match(/../g)!
        .map((x) => parseInt(x, 16) / 255);
      page.drawRectangle({
        x: x * mm,
        y: y * mm,
        width: w * mm,
        height: h * mm,
        color: rgb(r, g, blue),
      });
      page.drawImage(cache.get(c.id)!, {
        x: (x + b) * mm,
        y: (y + b) * mm,
        width: 63 * mm,
        height: 88 * mm,
      });
      for (const dx of [-1, 1])
        for (const dy of [-1, 1]) {
          const X = x + (dx < 0 ? b : w - b),
            Y = y + (dy < 0 ? b : h - b);
          for (const [ax, ay] of [
            [dx, 0],
            [0, dy],
          ])
            page.drawLine({
              start: { x: (X + 0.35 * ax) * mm, y: (Y + 0.35 * ay) * mm },
              end: { x: (X + 1.9 * ax) * mm, y: (Y + 1.9 * ay) * mm },
              thickness: 0.45,
              color: rgb(0, 0, 0),
            });
        }
    }
  }
  return new Blob([new Uint8Array(await pdf.save())], {
    type: "application/pdf",
  });
}
