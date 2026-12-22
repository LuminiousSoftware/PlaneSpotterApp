import { useState } from "react";
import { Award, Star, UserPlus } from "lucide-react";
import { action, type State } from "./data";

export function Badges({ s }: {s: State}) {
  const verified = s.mine.filter(c => c.status === "verified");
  const badges = [...new Set([...(s.badges ?? []), ...(s.rewards ?? []).map(r => r.title)])];
  const milestones = [
    ["First sighting", verified.length, 1],
    ["Type collector", new Set(verified.map(c => c.aircraft_icao)).size, 5],
    ["Airport explorer", new Set(verified.map(c => c.airport_icao)).size, 3],
  ] as const;
  return <section className="badgeShelf">
    <strong>My badges</strong>
    {badges.map(title => <div className="earned" key={title}><Award />{title}</div>)}
    {!s.badges && s.rewards === null && <p>Badge sync failed. Tap Refresh.</p>}
    <details>
      <summary>Spotting milestones · {milestones.filter(([,n,t])=>n>=t).length} / 3</summary>
      <p>Earn badges for your first verified catch, five aircraft types and three airports.</p>
      {milestones.map(([name,n,t]) => <div className={n>=t?"earned":"locked"} key={name}>
        <Star />{name} <small>{Math.min(n,t)} / {t}</small>
      </div>)}
    </details>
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
