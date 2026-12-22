// Plan-view symbols for locked collection slots. Wings and engines mirror around the fuselage.
export function Airframe({ code }: {code:string}) {
  const prop = code==="C172" || code==="AT76";
  const quad = ["A388","B744","B748"].includes(code);
  const length = ["A319","B788","C172"].includes(code) ? 80 : ["A321","A21N","B77W","A35K","B748"].includes(code) ? 110 : 98;
  return <svg viewBox="-58 -58 116 116" aria-hidden="true">
    <g fill="currentColor" transform={"rotate(35) translate(0 "+(-length/2)+")"}>
      {[1,-1].map(side=><g key={side} transform={"scale("+side+" 1)"}>
        <path d={"M0 0 Q5 1 5 15 L5 "+(length-24)+" Q4 "+(length-9)+" 0 "+length+"Z"}/>
        <path transform={"translate(0 "+length*.36+")"} d={prop?"M3 0H43Q49 0 49 4L48 10H3Z":"M3 0L45 25L50 26L49 30L23 22L5 19Z"}/>
        <path transform={"translate(0 "+(length-16)+")"} d="M2 0L18 10V14L2 9Z"/>
        {code!=="C172" && <rect x="14" y={length*.36-3} rx="2" width="6.5" height="15"/>}
        {quad && <rect x="29" y={length*.36+6} rx="2" width="5.5" height="14"/>}
        {prop && <path d={code==="C172"?"M0 0h12":"M8 24h18"} stroke="currentColor" strokeWidth="2"/>}
      </g>)}
      <path d="M-3 10 Q0 7 3 10" stroke="#132b42" fill="none" strokeWidth="2"/>
      <path d="M0 16V81" stroke="#c6e8ff" opacity=".45"/>
    </g>
  </svg>;
}
