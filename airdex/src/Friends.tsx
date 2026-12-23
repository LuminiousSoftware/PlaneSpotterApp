import { useState } from "react";
import { Camera, Layers, MapPin, Star, LockKeyhole, UserPlus } from "lucide-react";
import { action, type State } from "./data";

export function Badges({ s }: {s: State}) {
  const collected = s.mine.filter(c => c.status === "verified" || c.status === "collected");
  const badges = [...new Set([...(s.badges ?? []), ...(s.rewards ?? []).map(r => r.title)])];
  const [selected,select] = useState("");
  const patches = [
    ...badges.map(name => ({ name, Icon: Star, value: 1, goal: 1, color: "#ffc355",
      detail: s.rewards?.find(r => r.title===name)?.description || "Awarded to your account." })),
    {name:"First sighting",Icon:Camera,value:collected.length,goal:1,color:"#5fe3c0",detail:"Collect your first aircraft."},
    {name:"Type collector",Icon:Layers,value:new Set(collected.map(c => c.aircraft_icao)).size,goal:5,color:"#b2a1ff",detail:"Log five different aircraft types."},
    {name:"Airport explorer",Icon:MapPin,value:new Set(collected.map(c => c.airport_icao)).size,goal:3,color:"#77c6ff",detail:"Collect aircraft at three airports."},
  ];
  const chosen = patches.find(p => p.name===selected);
  return <section className="patches">
    <div className="row"><h2>My badges</h2><small>{patches.filter(p=>p.value>=p.goal).length} / {patches.length} earned</small></div>
    {!s.badges && s.rewards === null && <p>Badge sync failed. Tap Refresh.</p>}
    <div className="patchRow">
      {patches.map(({name,Icon,value,goal,color})=>
        <button key={name} onClick={()=>select(selected===name?"":name)} aria-expanded={selected===name}
          style={{"--ink":color} as React.CSSProperties} className={value>=goal?"medal":"medal pending"}>
          <span><Icon size={24} strokeWidth={2.2} fill={Icon===Star?"currentColor":"none"}/>{value<goal && <LockKeyhole size={14}/>}</span>
          {name}
        </button>)}
    </div>
    {chosen && <p className="patchInfo"><strong>{chosen.value>=chosen.goal?"Earned":chosen.value+" / "+chosen.goal}</strong> · {chosen.detail}</p>}
  </section>;
}

export function Friends({s,reload}:{s:State;reload:()=>void}) {
  const [handle,setHandle] = useState("");
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [confirm,setConfirm] = useState("");
  const contacts = s.contacts ?? [];
  const labels = {send:"Request sent to",accept:"Now friends with",decline:"Declined request from",cancel:"Cancelled request to",remove:"Removed"};
  async function change(op:keyof typeof labels, target:string) {
    setBusy(true);
    setMessage("");
    try {
      await action("friend_"+op,{handle:target});
      setMessage(op==="send" ? "" : labels[op]+" @"+target+".");
      if (op==="send") setHandle("");
      setConfirm("");
      reload();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {setBusy(false);}
  }
  return <div className="friends">
    <h1>Friends</h1>
    <section className="box">
      <span className="kicker"><UserPlus /> Your handle · @{s.profile.handle}</span>
      {s.id==="sample" ? <p>Sign in to add friends.</p> : !s.contacts ?
        <p>Friends unavailable. Tap Refresh to try again.</p> :
        <form onSubmit={e=>{e.preventDefault(); void change("send",handle.trim().toLowerCase().replace(/^@/,""));}}>
          <label>Add a friend by handle
            <input aria-label="Friend handle" placeholder="@handle" required autoCapitalize="none" autoCorrect="off" spellCheck={false} value={handle} onChange={e=>setHandle(e.target.value)}/>
          </label>
          <button className="primary" disabled={busy || !handle.trim()}>Send request</button>
        </form>}
      {message && <p role="status">{message}</p>}
    </section>
    {(["incoming","friends","sent"] as const).map(status=>{
      const list=contacts.filter(c=>c.status===status);
      if (!list.length && status!=="friends") return null;
      return <section className="box" key={status}>
        <h2>{{incoming:"Requests",friends:"My friends",sent:"Sent requests"}[status]} · {list.length}</h2>
        {!list.length && <p>Accepted friends will appear here, even before their first catch.</p>}
        {list.map(({handle:h})=><div className="contact" key={h}>
          <strong>@{h}</strong>
          {status==="sent" ? <button disabled={busy} onClick={()=>change("cancel",h)}>Cancel</button> :
           status==="incoming" ? <>
             <button className="primary" disabled={busy} onClick={()=>change("accept",h)}>Accept</button>
             <button disabled={busy} onClick={()=>change("decline",h)}>Decline</button>
           </> : confirm===h ? <>
             <button disabled={busy} onClick={()=>change("remove",h)}>Confirm removal</button>
             <button onClick={()=>setConfirm("")}>Keep</button>
           </> : <button onClick={()=>setConfirm(h)}>Remove</button>}
        </div>)}
      </section>
    })}
  </div>;
}
