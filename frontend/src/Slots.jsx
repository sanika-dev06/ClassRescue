import {useEffect,useState} from 'react'
import {api} from './App'
export default function Slots({id,done}){
  const [list,set]=useState(null),[msg,setMsg]=useState('')
  useEffect(()=>{api('disruptions/slots',{id}).then(set).catch(e=>setMsg(e.message))},[id])
  const move=s=>confirm(`Move ${s.label} to ${s.start}?`)&&api('disruptions/move',{id,lecture:s.lecture,start:s.start}).then(done).catch(e=>setMsg(e.message))
  return <div className="field"><h2>Alternative time slots</h2><p className="muted text-sm">Keeps the same faculty and room. Choosing one approves the move.</p>{msg&&<p>{msg}</p>}
    {list&&!list.length&&<p>No conflict-free slot is left today.</p>}{list?.map(s=><button key={s.lecture+s.start} className="pill mr-2 mt-2" onClick={()=>move(s)}>{s.label}: {s.old} to {s.start}-{s.end}</button>)}</div>}
