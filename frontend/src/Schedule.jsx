import {useState} from 'react'
import {Clock,MapPin,User,MoreVertical,ChevronLeft,ChevronRight} from 'lucide-react'
import {api,useData,statusOf} from './App'
const TONE={Completed:'#22C55E',Ongoing:'#C084FC',Upcoming:'#A78BFA',Rescheduled:'#F59E0B'}
export function Lectures({rows,error,menu}){
  if(error)return <p>{error}</p>
  if(!rows)return <p className="muted">Loading…</p>
  if(!rows.length)return <p className="muted py-6 text-center">No lectures match.</p>
  return <ol className="sched">{rows.map(r=>{const s=statusOf(r);return <li key={r.id} style={{'--tone':TONE[s]}}>
    <time><b>{r.start_time}</b><span>{r.end_time}</span></time>
    <div className="slot"><div><b>{r.subject}</b> <span className="pill">{r.class_name}</span><p><User size={13}/>{r.faculty!==r.old_faculty&&<s>{r.old_faculty}</s>}{r.faculty}<MapPin size={13}/>{r.room!==r.old_room&&<s>{r.old_room}</s>}{r.room}</p></div>
      <span className="state">● {s}</span>{menu&&<details><summary aria-label="Lecture actions"><MoreVertical size={18}/></summary><div>{menu(r)}</div></details>}</div></li>})}</ol>}
export default function Daily({admin}){
  const [day,setDay]=useState(new Date().toLocaleDateString('en-CA')),[tick,set]=useState(0),[msg,setMsg]=useState(''),[q,setQ]=useState(new URLSearchParams(location.search).get('q')||''),[pick,setPick]=useState({})
  const [t,e]=useData('timetable?date='+day,tick)
  const shift=n=>setDay(new Date(Date.parse(day)+n*864e5).toISOString().slice(0,10))
  const rows=t?.filter(r=>Object.entries(pick).every(([k,v])=>!v||r[k]===v)&&[r.subject,r.faculty,r.room,r.class_name].join(' ').toLowerCase().includes(q.toLowerCase()))
  const menu=r=><><button onClick={()=>{dispatchEvent(new CustomEvent('edit-lecture',{detail:r}))}}>Edit</button><button onClick={()=>confirm('Delete this lecture?')&&api(`manage/lectures/${r.id}/delete`,{}).then(()=>set(x=>x+1)).catch(x=>setMsg(x.message))}>Delete</button></>
  return <section className="card space-y-3">
    <div className="flex flex-wrap gap-2 items-center"><button className="field !w-auto" aria-label="Previous day" onClick={()=>shift(-1)}><ChevronLeft size={16}/></button><input type="date" aria-label="Date" className="field !w-auto" value={day} onChange={x=>x.target.value&&setDay(x.target.value)}/><button className="field !w-auto" aria-label="Next day" onClick={()=>shift(1)}><ChevronRight size={16}/></button><h2 className="ml-2"><Clock size={16} className="inline mr-2"/>{new Date(day+'T00:00').toDateString()}</h2></div>
    <div className="grid sm:grid-cols-4 gap-2"><input aria-label="Search" placeholder="Search lectures" className="field" value={q} onChange={x=>setQ(x.target.value)}/>{[['class_name','class'],['faculty','faculty'],['room','room']].map(([k,l])=><select key={k} aria-label={l} className="field" value={pick[k]||''} onChange={x=>setPick({...pick,[k]:x.target.value})}><option value="">Any {l}</option>{[...new Set(t?.map(r=>r[k]))].map(v=><option key={v}>{v}</option>)}</select>)}</div>
    {msg&&<p role="status">{msg}</p>}<Lectures rows={rows} error={e} menu={admin&&menu}/></section>}
