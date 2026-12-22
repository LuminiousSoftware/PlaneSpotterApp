import { Award } from "lucide-react";

const cards = [
  ["A388", "Airbus A380", "#ffba55", "Look for two rows of windows along the full fuselage and four engines under the wings."],
  ["B744", "Boeing 747-400", "#76dfcb", "Look for a short upper deck behind the cockpit, four engines and upright winglets on most variants."],
  ["B789", "Boeing 787-9", "#9ebeff", "Look for two engines with sawtooth edges at the rear and long, swept wingtips. Check the registration to confirm the variant."],
];

function Silhouette({ code }: { code: string }) {
  const dream = code === "B789";
  return (
    <svg viewBox="0 0 180 72" aria-hidden="true" fill="currentColor">
      <path d="M8 41 Q10 36 21 33 L137 33 L153 9 H162 L158 35 L174 38 L158 42 L137 48 H27 Q8 47 8 41" />
      {code === "A388" && <path d="M13 38 Q18 28 32 28 H131 L149 35 H20Z" />}
      {code === "B744" && <path d="M13 38 Q18 26 32 26 H52 L75 35 H19Z" />}
      <path d="M19 36 H136" stroke="#112337" strokeWidth="2" strokeDasharray="2 3" />
      {!dream && <path d={code === "B744" ? "M22 31 H52" : "M22 32 H128"} stroke="#112337" strokeWidth="2" strokeDasharray="2 3" />}
      <path d="M66 41 L120 18 L126 18 L91 43Z" stroke="#112337" strokeWidth="1" />
      <rect x="61" y="46" width="21" height="12" rx="4" />
      {!dream && <rect x="91" y="45" width="17" height="10" rx="3" />}
    </svg>
  );
}

export function FoundingPack() {
  return (
    <section className="founding">
      <div className="kicker"><Award size={18} /> Founding Spotter</div>
      <details>
        <summary>Open your 3 recognition cards</summary>
        <p>These are spotting guides. Your verified total only counts your own catches.</p>
        <div className="guides">
          {cards.map(([code, name, color, cue]) => (
            <article key={code} style={{color}}>
              <span className="kicker">{code}</span>
              <Silhouette code={code} />
              <strong>{name}</strong>
              <p>{cue}</p>
            </article>
          ))}
        </div>
      </details>
    </section>
  );
}
