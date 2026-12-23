// Plan-view symbols for locked collection slots. Wings and engines mirror around the fuselage.
export function Airframe({ code }: {code:string}) {
  const single = ["C152","C172","C182","C208","PA28","SR22","PC12"].includes(code);
  const prop = single || /^(AT|DH8|SF34|SB20|DA42)/.test(code);
  const rear = /^(CRJ|E1[34]5|F70|F100|GL|FA|CL60|C[567]|B712)/.test(code);
  const quad = ["A388","B744","B748","B742","B743","B74S","BLCF","A342","A343","A345","A346","RJ85","RJ1H"].includes(code);
  const length = ["A319","B788","C172"].includes(code) ? 80 : ["A321","A21N","B77W","A35K","B748"].includes(code) ? 110 : 98;
  return <svg viewBox="-58 -58 116 116" aria-hidden="true">
    <g fill="currentColor" transform={"rotate(35) translate(0 "+(-length/2)+")"}>
      {[1,-1].map(side=><g key={side} transform={"scale("+side+" 1)"}>
        <path d={"M0 0 Q5 1 5 15 L5 "+(length-24)+" Q4 "+(length-9)+" 0 "+length+"Z"}/>
        <path transform={"translate(0 "+length*.36+")"} d={prop?"M3 0H43Q49 0 49 4L48 10H3Z":"M3 0L45 25L50 26L49 30L23 22L5 19Z"}/>
        <path transform={"translate(0 "+(length-16)+")"} d="M2 0L18 10V14L2 9Z"/>
        {!single && <rect x={rear?"6":"14"} y={rear?length-33:length*.36-3} rx="2" width="6.5" height="15"/>}
        {quad && <rect x="29" y={length*.36+6} rx="2" width="5.5" height="14"/>}
        {prop && <path d={single?"M0 0h12":"M8 "+(length*.36-3)+"h18"} stroke="currentColor" strokeWidth="2"/>}
      </g>)}
      <path d="M-3 10 Q0 7 3 10" stroke="#132b42" fill="none" strokeWidth="2"/>
      <path d="M0 16V81" stroke="#c6e8ff" opacity=".45"/>
    </g>
  </svg>;
}
