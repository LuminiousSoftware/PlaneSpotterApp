import { useState } from "react";
import { Star, Zap, X, Trophy, ArrowRight } from "lucide-react";
import { Airframe } from "./Airframe";
import { tier, type Kind } from "./data";

function shuffle<T>(input:T[]) {
  const values = [...input];
  for(let i=values.length-1;i>0;i--) {
    const j=Math.floor(Math.random()*(i+1));
    [values[i],values[j]]=[values[j],values[i]];
  }
  return values;
}

type Progress = {stars:string[]; retry:string[]; best:number};
function load(key:string):Progress {
  try {
    const p=JSON.parse(localStorage.getItem(key) || "null");
    if(Array.isArray(p?.stars)&&Array.isArray(p.retry)&&Number.isInteger(p.best)) return p;
  } catch { /* Private browsing may disable device storage. */ }
  return {stars:[],retry:[],best:0};
}

export function School({types,user}:{types:Kind[];user:string}) {
  const key="airdex.school.v1."+user;
  const [book,save]=useState(()=>load(key));
  const [round,start]=useState<{target:Kind;choices:Kind[]}[]>([]);
  const [index,step]=useState(0);
  const [answer,pick]=useState("");
  const [points,score]=useState(0);
  const [temporary,warn]=useState(false);
  if(types.length<4) return null;
  const card=round[index], reverse=index%2===1;
  const hit=card && answer===card.target.icao;
  function play(){
    const priority=(t:Kind)=>book.retry.includes(t.icao)?0:book.stars.includes(t.icao)?2:1;
    const pool=shuffle(types).sort((a,b)=>priority(a)-priority(b)).slice(0,5);
    start(pool.map(target=>{
      const others=shuffle(types.filter(t=>t.icao!==target.icao && t.family!==target.family));
      return {target,choices:shuffle([target,...others.slice(0,3)])};
    }));
    step(0);pick("");score(0);
  }
  function choose(code:string){
    if(answer || !card) return;
    pick(code);
    const id=card.target.icao, correct=id===code;
    const total=points+Number(correct);
    score(total);
    const next={
      stars:correct?[...new Set([...book.stars,id])]:book.stars,
      retry:correct?book.retry.filter(x=>x!==id):[...new Set([...book.retry,id])],
      best:index===round.length-1?Math.max(book.best,total):book.best,
    };
    save(next);
    try { localStorage.setItem(key,JSON.stringify(next)); } catch {warn(true);}
  }
  return <>
    <button className="schoolLaunch" onClick={play}>
      <Zap size={18} fill="currentColor"/><b>Flight school</b>
      <span><Star size={14} fill="currentColor"/> {book.stars.length}/{types.length}</span>
      Play <ArrowRight size={16}/>
    </button>
    {!!round.length && <div className="backdrop schoolOverlay">
      <section role="dialog" aria-modal="true" aria-label="Flight school" className="modal box school">
        <div className="row"><span className="kicker"><Zap size={17}/> FLIGHT SCHOOL</span>
          <button aria-label="Close game" onClick={()=>start([])}><X/></button></div>
        {card ? <>
          <div className="row"><small>Question {index+1} of {round.length}</small><strong>{points} correct</strong></div>
          <progress value={index+Number(!!answer)} max={round.length} aria-label="Round progress"/>
          <div className="quizArt" style={{"--tone":tier[card.target.rarity_tier]} as React.CSSProperties}>
            <Airframe code={card.target.icao}/>
            <h2>{reverse?card.target.family:card.target.icao}</h2>
          </div>
          <strong>{reverse?"Which code matches this aircraft?":"Which aircraft uses this code?"}</strong>
          <div className="answers">
            {card.choices.map(t=><button key={t.icao} disabled={!!answer} onClick={()=>choose(t.icao)}
              className={!answer?"":t.icao===card.target.icao?"correct":answer===t.icao?"wrong":""}>
              {reverse?t.icao:t.family}
            </button>)}
          </div>
          <p aria-live="polite">{!answer?"Earn a star for each type you learn.":(hit?"Correct! ":"Try this one again next round. ")+card.target.icao+" · "+card.target.family}</p>
          {answer && <button className="primary" onClick={()=>{step(index+1);pick("")}}>{index+1===round.length?"Results":"Next question"} <ArrowRight/></button>}
        </> : <>
          <Trophy size={46} className="gold"/>
          <h2>{points} / {round.length} correct</h2>
          <p>Best round {book.best} · {book.stars.length} types learned</p>
          {round.map(({target:t})=><div key={t.icao} className="row"><strong>{t.icao}</strong><small>{t.family}</small>
            <Star size={16} color={book.retry.includes(t.icao)?"#67849b":"#ffbd50"}/></div>)}
          <button className="primary" onClick={play}>Play again</button>
        </>}
        <small>{temporary?"Storage unavailable. Progress lasts until you leave the binder.":"Practice stars stay on this device. Verified photos earn XP."}</small>
      </section>
    </div>}
  </>;
}
