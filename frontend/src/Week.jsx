import {useEffect,useState} from 'react'
import {api} from './App'
const iso=d=>d.toLocaleDateString('en-CA')
export default function Week(){
  const [show,setShow]=useState(false),[off,setOff]=useState(0),[cls,setCls]=useState(''),[days,set]=useState([]),[msg,setMsg]=useState('')
  useEffect(()=>{if(!show)return;const m=new Date();m.setDate(m.getDate()-(m.getDay()+6)%7+off*7)
    const list=[0,1,2,3,4,5].map(i=>{const d=new Date(m);d.setDate(m.getDate()+i);return d})
    Promise.all(list.map(d=>api('timetable?date='+iso(d)).then(rows=>({d,rows})))).then(set).catch(e=>setMsg(e.message))},[show,off])
  return <section className="card space-y-3"><div className="flex flex-wrap gap-2 items-center"><button className="btn" onClick={()=>setShow(!show)}>{show?'Hide weekly view':'Show weekly view'}</button>
    {show&&<><button className="field !w-auto" onClick={()=>setOff(off-1)}>Previous week</button><button className="field !w-auto" onClick={()=>setOff(off+1)}>Next week</button>
    <select aria-label="Class" className="field !w-auto" value={cls} onChange={e=>setCls(e.target.value)}><option value="">All classes</option><option>SY-A</option><option>SY-B</option></select></>}</div>{msg}
    {show&&<div className="grid grid-flow-col auto-cols-[minmax(150px,1fr)] gap-2 overflow-x-auto">{days.map(({d,rows})=><div key={iso(d)}><b>{d.toDateString().slice(0,10)}</b>{rows.filter(r=>!cls||r.class_name===cls).map(r=><div key={r.id} className="field text-xs mt-2">{r.start_time}-{r.end_time}<br/><b>{r.class_name} {r.subject}</b><br/>{r.faculty}, {r.room}</div>)}{!rows.length&&<p className="muted text-sm">No lectures</p>}</div>)}</div>}</section>}
