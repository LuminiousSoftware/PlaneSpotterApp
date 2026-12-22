import { Award } from "lucide-react";

import { Plane } from "lucide-react";
import type { Reward } from "./data";

function Silhouette({ code }: { code: string }) {
  if (!["B789", "A388", "B744"].includes(code)) return <Plane size={60} />;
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

export function RewardPack({ pack }: { pack: Reward }) {
  const cards = pack.cards;
  return (
    <section className="founding">
      <div className="kicker"><Award size={18} /> {pack.title}</div>
      {cards.length > 0 ? <details>
        <summary>{cards.length} recognition {cards.length === 1 ? "card" : "cards"}</summary>
        <p>{pack.description}</p>
        <div className="guides">
          {cards.map(({code, name, color, cue}) => (
            <article key={code} style={{color}}>
              <span className="kicker">{code}</span>
              <Silhouette code={code} />
              <strong>{name}</strong>
              <p>{cue}</p>
            </article>
          ))}
        </div>
      </details> : pack.description && <p>{pack.description}</p>}
    </section>
  );
}
