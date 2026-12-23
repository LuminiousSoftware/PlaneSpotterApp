import {Check,Hourglass,Plus,Trophy} from "lucide-react";
import type {State} from "./data";
import {Airframe} from "./Airframe";

const goals = [
  ["Runway regulars", "A320 B738 A321"],
  ["Dreamliner trio", "B788 B789 B78X"],
  ["Next generation", "A20N A21N B38M BCS3"],
  ["Big wings", "B77W A359 A333 A388"],
  ["Island hoppers", "AT76 DH8D SF34 C208"],
  ["Pilot school", "C152 C172 PA28 SR22"],
  ["Regional jets", "E190 E195 E295 CRJ9"],
  ["Four engines", "B744 B748 A343 A346"],
  ["Heavy lifters", "A3ST A337 BLCF"],
  ["Business class", "GLF6 FA7X PC12 GLEX"],
];
export function Sets({s,capture,open}:{s:State;capture:(code:string)=>void;open:(id:string)=>void}) {
  const valid=s.mine.filter(c=>c.status==="pending_review" || c.status==="verified");
  return <section className="sets">
    <p>Fill each set with photos. Pending shots count here until reviewed. Only verified catches earn XP.</p>
    {goals.map(([title,codes],i)=>{
      const group=codes.split(" ").map(code=>({
        code, name:s.types.find(t=>t.icao===code)?.family,
        shot:valid.find(c=>c.aircraft_icao===code && c.status==="verified") ?? valid.find(c=>c.aircraft_icao===code)
      }));
      if(group.some(t=>!t.name)) return null;
      const count=group.filter(t=>t.shot).length;
      return <article key={title} style={{"--accent":["#7ce4d0","#ffbf63","#b8a6ff"][i%3]} as React.CSSProperties}>
        <div className="row"><h3>{title}</h3><b>{count===group.length && <Trophy size={18}/>} {count}/{group.length}</b></div>
        <div className="slots">
          {group.map(({code,name,shot})=><button key={code} aria-label={name+" · "+(shot?.status??"Log a catch")} className={shot?"filled":""}
            onClick={()=>shot?open(shot.id):capture(code)}>
            <Airframe code={code}/>{code}
            {shot ? (shot.status==="verified"?<Check/>:<Hourglass/>):<Plus/>}
          </button>)}
        </div>
      </article>
    })}
  </section>;
}
