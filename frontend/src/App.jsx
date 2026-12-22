import {useEffect,useState} from 'react'
import {Routes,Route,NavLink,Link,Navigate,useLocation,useNavigate} from 'react-router-dom'
import Auth,{Logo} from './Auth'
import Shell from './Workspace'
import Slots from './Slots'
import {Home,Calendar,Sparkles,TriangleAlert,Users,Bell,History,Settings,LogOut,Menu} from 'lucide-react'
export async function api(path,body){
  const r=await fetch('/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
  const d=await r.json().catch(()=>({error:'Server unreachable. Is Flask running?'}))
  if(!r.ok)throw Error(d.error||'Request failed');return d}
export function useData(path,tick){const [d,set]=useState(null),[e,setE]=useState('')
  useEffect(()=>{api(path).then(set).catch(x=>setE(x.message))},[path,tick]);return [d,e]}
export function Table({data,cols,error}){
  if(error)return <p style={{color:'#EF4444'}}>{error}</p>
  if(!data)return <p className="muted">Loading…</p>
  if(!data.length)return <p className="muted">Nothing here yet.</p>
  return <table className="w-full text-sm"><thead><tr>{cols.map(c=><th key={c[0]}>{c[0]}</th>)}</tr></thead><tbody>{data.map(r=><tr key={r.id} style={r.status==='Modified'?{background:'#9333EA44'}:{}}>{cols.map(c=><td key={c[0]}>{c[1](r)}</td>)}</tr>)}</tbody></table>}
export function statusOf(r){if(r.status==='Modified')return 'Rescheduled';const n=new Date(),d=new Date(n-n.getTimezoneOffset()*6e4).toISOString(),day=d.slice(0,10),now=n.toTimeString().slice(0,5)
  return r.date<day||(r.date===day&&r.end_time<=now)?'Completed':r.date===day&&r.start_time<=now?'Ongoing':'Upcoming'}
const val=(now,old)=>now===old?now:<><s className="muted">{old}</s> <b>{now}</b></>
export const ttCols=[['Time',r=>`${r.start_time}-${r.end_time}`],['Class',r=>r.class_name],['Subject',r=>r.subject],['Faculty',r=>val(r.faculty,r.old_faculty)],['Room',r=>val(r.room,r.old_room)],['Status',r=>statusOf(r)]]
export function Assistant({done}){
  const [text,setText]=useState(''),[d,setD]=useState(null),[p,setP]=useState(null),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false)
  async function run(fn){setBusy(true);setMsg('');try{await fn()}catch(x){setMsg(x.message)}setBusy(false)}
  const analyze=()=>run(async()=>{setD(null);setP(null);const a=await api('disruptions/analyze',{text});if(a.clarify)return setMsg(a.clarify);setD(a);setP(await api('disruptions/suggest',{id:a.id}));done()})
  const apply=()=>confirm('Apply these timetable changes?')&&run(async()=>{const r=await api('disruptions/apply',{id:d.id});if(r.valid){setMsg('Timetable updated.');setP(null);setD(null)}else setP(r);done()})
  return <section className="card space-y-3"><h2 className="flex gap-2"><Sparkles color="#C084FC"/>AI Disruption Assistant</h2>
    <textarea aria-label="Describe the disruption" className="field" value={text} onChange={e=>setText(e.target.value)} placeholder="Patil sir is on leave after 11 AM."/>
    <div className="flex flex-wrap gap-2 text-xs">{['Patil sir is on leave after 11 AM.','Lab 2 computers are unavailable today.','Room 301 is unavailable from 10 AM to 12 PM.'].map(x=><button key={x} className="field !w-auto" onClick={()=>setText(x)}>{x}</button>)}</div>
    <button className="btn" disabled={busy||!text} onClick={analyze}>{busy?'Working…':'Analyze disruption'}</button>
    {msg&&<p role="status">{msg}</p>}
    {d&&p&&<div className="space-y-3">
      <div className="field"><h2>Disruption summary</h2><p>{d.description}</p><p className="muted text-sm">{d.disruption_type}: {d.resource_name}, {d.start_time}-{d.end_time}. {d.explanation}</p></div>
      <div className="field overflow-x-auto"><h2>Recommended recovery plan</h2><Table data={p.changes} cols={[['Affected lecture',c=>`${c.cls} ${c.subject} ${c.start}`],[d.disruption_type==='faculty'?'Current faculty':'Current room',c=>c.old],['Alternative',c=>c.new],['Why',c=>c.reason]]}/></div>
      <div className="field"><h2>Conflicts</h2>{p.unsolved.map(u=><p key={u}>Unresolved: {u}</p>)}{p.conflicts.map((c,i)=><p key={i}>{c.type}: {c.explanation}</p>)}<p>{p.valid?'Validation passed':p.message}</p></div>
      <Slots key={d.id} id={d.id} done={()=>{setD(null);setP(null);setMsg('Lecture moved.');done()}}/>
      <button className="field !w-auto mr-2" onClick={()=>run(async()=>{await api('disruptions/reject',{id:d.id});setD(null);setP(null);setMsg('Proposal rejected.');done()})}>Reject</button>
      {p.valid&&<button className="btn" disabled={busy} onClick={apply}>{p.changes.length?'Apply Changes':'Mark resolved (no classes affected)'}</button>}</div>}
  </section>}
export function Past({tick,limit}){const [d,e]=useData('disruptions/history',tick),[s,set]=useState(''),[find,setFind]=useState('')
  return <section className="card space-y-3"><h2>Disruption history</h2>
    <input aria-label="Search history" placeholder="Search history" className="field !w-auto mr-2" onChange={e=>setFind(e.target.value)}/><select aria-label="Status filter" className="field !w-auto" value={s} onChange={x=>set(x.target.value)}><option value="">All</option>{['Resolved','Pending','No solution','Rejected'].map(x=><option key={x}>{x}</option>)}</select>
    <Table error={e} data={d&&d.filter(x=>(!s||x.status===s)&&JSON.stringify(x).toLowerCase().includes(find.toLowerCase())).slice(0,limit)} cols={[['When (UTC)',r=>r.created_at],['Type',r=>r.disruption_type],['Description',r=>r.description],['Class',r=>[...new Set(r.changes.map(c=>c.class_name))].join(', ')||'-'],['Changes',r=>r.changes.map((c,i)=><div key={i}>{c.class_name} {c.subject}: {c.fchg?c.faculty:c.room.split(' to ')[0]===c.room.split(' to ')[1]?'time changed':c.room}</div>)],['Status',r=>r.status]]}/></section>}
export function Resources({only}){const [f,a]=useData('faculty'),[r,b]=useData('rooms'),[t]=useData('timetable')
  const busy=(k,v)=>t?.filter(x=>x[k]===v).map(x=>`${x.start_time}-${x.end_time}`).join(', ')||'none'
  return <>{only!=='rooms'&&<section className="card"><h2>Faculty</h2><Table data={f} error={a} cols={[['Name',x=>x.name],['Subjects',x=>x.subjects],['Working hours',x=>x.availability],['Assigned today',x=>busy('faculty',x.name)]]}/></section>}
    {only!=='faculty'&&<section className="card"><h2>Rooms</h2><Table data={r} error={b} cols={[['Room',x=>x.room_name],['Type',x=>x.room_type],['Capacity',x=>x.capacity],['Open',x=>x.availability],['Booked today',x=>busy('room',x.room_name)]]}/></section>}</>}
export default function App(){
  const path=useLocation().pathname
  if(['/login','/register','/forgot','/reset'].includes(path))return <Auth/>
  return <Shell/>}
