import { useId } from "react";

// A layered airport scene sized to keep the aircraft on the right at phone widths.
export function Skyline() {
  const id = useId().replace(/:/g,"");
  return <svg className="skyline" aria-hidden="true" viewBox="0 0 400 216" preserveAspectRatio="xMaxYMid slice">
    <defs>
      <linearGradient id={id+"sky"} x2="0" y2="1">
        <stop stopColor="#204280"/><stop offset=".29" stopColor="#83749d"/>
        <stop offset=".53" stopColor="#ff9875"/><stop offset=".67" stopColor="#ffcc76"/><stop offset="1" stopColor="#112542"/>
      </linearGradient>
      <radialGradient id={id+"sun"}>
        <stop stopColor="#ffe99c"/><stop offset="1" stopColor="#ff9966" stopOpacity="0"/>
      </radialGradient>
      <linearGradient id={id+"shade"} x2="1" y2=".05">
        <stop stopColor="#0d203c"/><stop offset=".32" stopColor="#102342" stopOpacity=".93"/>
        <stop offset=".7" stopColor="#162242" stopOpacity="0"/>
      </linearGradient>
    </defs>
    <path fill={"url(#"+id+"sky)"} d="M0 0H400V216H0z"/>
    <circle cx="310" cy="104" r="95" fill={"url(#"+id+"sun)"}/>
    <circle cx="310" cy="104" r="38" fill="#ffefae"/>
    <g fill="#ffe4c5" opacity=".54">
      <path d="M132 45l93-10 33 2-37 3 19 1zM331 32l69-11v8zM333 87l46-8 21 3zM254 111l38-4 36 4z"/>
      <path d="M89 89l122-21 17 2 24-1-76 16zM284 19l46-8 8 2z"/>
    </g>
    <path fill="#975571" d="M0 127L190 99l41 23 26-11 20 9 10-4 23 12 28-14 8 2 32-19 22 9V177H0z"/>
    <path fill="#563f64" d="M0 140l162-46 81 41 21-9 12 5 17-3 15 8 54-22 8 2 30-12v81H0z"/>
    <path fill="#263353" d="M0 170l197-61 55 31 16-2 42 9 62-24 28-3v70H0z"/>
    <g fill="#101f36">
      <path d="M0 145H216v-6h10v-8h14v8h41v6h42v-11h44v5h33v77H0z"/>
      <path d="M348 139v-31l-5-3-3-12h25l-3 12-5 3v31zM338 92v-2l14-4 15 4v2zM351 89V75h2v14z"/>
      <path d="M343 95h19l-2 6h-15z" fill="#ffa36f"/>
      <path d="M348 94v9m8-9v9" stroke="#16223a" strokeWidth="2"/>
    </g>
    <g fill="#ffd794">
      <circle cx="352" cy="74" r="1.6"/>
      {Array.from({length:26},(_,i)=><rect key={i} x={209+i*8} y={i%4===0?148:151} width={i%3===0?5:2} height="1.4"/>)}
    </g>
    <g transform="translate(294 66) rotate(-17)">
      <path d="M-148 6L-27 4M-148 12L-17 9" stroke="#ffe0bd" strokeWidth="1.3" opacity=".65"/>
      <path fill="#0b1930" d="M-66 -3l3-2 12 1-7-21 7 1 17 20 38-1-29-26 8 1 43 25 21 1q8 0 15 6-1 5-18 5H17l-39 24-8-1 24-24-36-2-15 7-5-1 9-9z"/>
      <path d="M-9-17h11q6 4 0 6H-9zM-14 15h13q5 3 0 7h-13z" fill="#0b1930"/>
      <path d="M-32-3L40-3 51-1" fill="none" stroke="#ffbb89" strokeWidth="1"/>
    </g>
    <path fill={"url(#"+id+"shade)"} d="M0 0H400V216H0z"/>
    <path fill="#0e1e35" d="M0 161H400V216H0z"/>
  </svg>;
}
