import {useState,useEffect} from 'react'
import {api,useData,Table} from './App'
const FIELDS={lectures:[['date','Date','date'],['start_time','Start','time'],['end_time','End','time'],['class_id','Class',[[1,'SY-A'],[2,'SY-B']]],['subject','Subject'],['faculty_id','Faculty','faculty'],['room_id','Room','rooms']],
  faculty:[['name','Name'],['subjects','Subjects (comma separated)'],['availability','Availability']],rooms:[['room_name','Room name'],['room_type','Type',[['classroom','classroom'],['lab','lab']]],['capacity','Capacity','number'],['availability','Availability']]}
export function Manage({kind}){
  const [tick,set]=useState(0),[d,e]=useData('manage/'+kind,tick),[F]=useData('manage/faculty',tick),[R]=useData('manage/rooms',tick),[f,setF]=useState({}),[msg,setMsg]=useState('')
  useEffect(()=>{if(kind!=='lectures')return;const h=e=>{const r=e.detail;setF(Object.fromEntries(['id','date','start_time','end_time','class_id','subject','faculty_id','room_id'].map(k=>[k,r[k]])));document.getElementById('manage-lectures')?.scrollIntoView({behavior:'smooth'})};addEventListener('edit-lecture',h);return()=>removeEventListener('edit-lecture',h)},[])
  const opts=t=>Array.isArray(t)?t:t==='faculty'?F?.map(x=>[x.id,x.name]):t==='rooms'?R?.map(x=>[x.id,x.room_name]):null
  const show=(r,[k,,t])=>opts(t)?.find(o=>o[0]==r[k])?.[1]??r[k]
  const act=async(path,b)=>{try{await api(path,b);setF({});setMsg('Saved.');set(x=>x+1);return true}catch(x){setMsg(x.message)}}
  return <section id={'manage-'+kind} className="card space-y-3"><h2 className="capitalize">Manage {kind}</h2>
    <form className="grid sm:grid-cols-4 gap-2" onSubmit={x=>{x.preventDefault();act('manage/'+kind,f)}}>{FIELDS[kind].map(([k,l,t])=>opts(t)?<select key={k} aria-label={l} required className="field" value={f[k]??''} onChange={x=>setF({...f,[k]:x.target.value})}><option value="">{l}</option>{opts(t).map(o=><option key={o[0]} value={o[0]}>{o[1]}</option>)}</select>:<input key={k} aria-label={l} placeholder={l} required type={t||'text'} className="field" value={f[k]??''} onChange={x=>setF({...f,[k]:x.target.value})}/>)}
      <button className="btn">{f.id?'Save changes':'Add'}</button>{f.id&&<button type="button" className="field" onClick={()=>setF({})}>Cancel</button>}</form>
    <p role="status">{msg}</p>
    <Table data={d} error={e} cols={[...FIELDS[kind].map(x=>[x[1],r=>show(r,x)]),['Actions',r=><><button className="mr-3" onClick={()=>setF(r)}>Edit</button><button onClick={()=>confirm('Delete this?')&&act(`manage/${kind}/${r.id}/delete`,{})}>Delete</button></>]]}/></section>}
function Bars({title,rows}){const count={};rows.forEach(x=>count[x]=(count[x]||0)+1);const max=Math.max(1,...Object.values(count))
  return <section className="card space-y-2"><h2>{title}</h2>{!rows.length&&<p className="muted">No data yet.</p>}{Object.entries(count).map(([k,v])=><div key={k}>{k}: {v}<div className="h-2 rounded bg-purple-500" style={{width:v/max*100+'%'}}/></div>)}</section>}
export function Reports(){const [t]=useData('timetable'),[H]=useData('disruptions/history')
  return <><h1>Reports</h1><p className="muted">Timetable figures are for today. Disruption figures cover all records.</p><div className="grid md:grid-cols-2 gap-4"><Bars title="Faculty workload (lectures)" rows={t?.map(x=>x.faculty)||[]}/><Bars title="Room use (lectures)" rows={t?.map(x=>x.room)||[]}/><Bars title="Disruptions by status" rows={H?.map(x=>x.status)||[]}/><Bars title="Rescheduled lectures by class" rows={H?.flatMap(x=>x.changes.map(c=>c.class_name))||[]}/></div></>}
export function Profile({u,out}){const [f,set]=useState({full_name:u.full_name,college_name:u.college_name}),[msg,setMsg]=useState('')
  return <form className="card space-y-3 max-w-lg" onSubmit={e=>{e.preventDefault();api('profile',f).then(()=>location.reload()).catch(x=>setMsg(x.message))}}><h1>Profile</h1><p className="muted">{u.email}, {u.role}</p>
    {['full_name','college_name'].map(k=><input key={k} aria-label={k.replace('_',' ')} className="field" value={f[k]} onChange={e=>set({...f,[k]:e.target.value})}/>)}<p>{msg}</p><button className="btn">Save profile</button> <button type="button" className="field !w-auto" onClick={out}>Logout</button></form>}
