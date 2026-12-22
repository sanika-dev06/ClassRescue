import {useEffect,useState} from 'react'
import {Routes,Route,NavLink,Link,Navigate,useLocation,useNavigate} from 'react-router-dom'
import {LayoutDashboard,Calendar,Users,DoorOpen,Sparkles,RefreshCw,Bell,History,BarChart3,PieChart,Settings,Menu} from 'lucide-react'
import {api,useData,Table,Assistant,Past,Resources,statusOf} from './App'
import {Manage,Reports,Profile} from './Pages'
import {Logo} from './Auth'
import hero from './hero.jpg'
import Slots from './Slots'
import Week from './Week'
import Daily,{Lectures} from './Schedule'
import './shell.css'
function Dashboard({u}){
  const admin=u.role==='Administrator'
  const [t,e]=useData('timetable'),[N]=useData('inbox')
  const mine=u.role==='Faculty'?t?.filter(r=>u.full_name.toLowerCase().split(' ').includes(r.faculty.toLowerCase())):t
  return <>
    <div className="rounded-2xl px-7 py-6" style={{background:`linear-gradient(90deg,#21103D 40%,#21103D22),url(${hero}) right/auto 100% no-repeat #21103D`}}><p className="muted text-sm">{new Date().toDateString()}</p><h1>Welcome back, {u.full_name}</h1><p className="muted">Keep every class running, even when plans change.</p></div>
    {admin&&<Stats/>}
    <div className="grid xl:grid-cols-[3fr_2fr] gap-4 items-start"><section className="card"><div className="flex justify-between"><h2>{u.role==='Faculty'?'My schedule':"Today's schedule"}</h2><Link to="/timetable">Open timetable</Link></div><Lectures rows={mine} error={e}/></section>
      <div className="grid gap-4">{admin&&<Side/>}<section className="card"><h2>Recent updates</h2>{N?.length?N.slice(0,4).map(n=><p key={n.id} className="border-l-2 border-purple-500 pl-3 mb-3 text-sm">{n.message}</p>):<p className="muted">Approved changes will appear here.</p>}</section></div></div></>}
function Stats(){const [t]=useData('timetable'),[s]=useData('dashboard'),[F]=useData('faculty'),[R]=useData('rooms'),[H]=useData('disruptions/history')
  const changed=t?.filter(r=>r.status==='Modified').length
  return <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">{[['Total classes',t?.length,'Scheduled today',Calendar,t?.length,'/timetable'],['Active disruptions',s?.active,'Need attention',Bell,H?.length,'/history'],['Faculty available',s?.faculty,`of ${F?.length??'…'} faculty`,Users,F?.length,'/faculty-management'],['Available rooms',s?.rooms,`of ${R?.length??'…'} rooms`,DoorOpen,R?.length,'/rooms'],['Rescheduled',changed,'Lectures today',RefreshCw,t?.length,'/rescheduling'],['Pending approvals',H?.filter(h=>h.status==='Pending').length,'Awaiting review',History,H?.length,'/rescheduling']].map(([l,v,d,I,of,to])=><Link to={to} key={l} className="tile"><i><I size={20}/></i><b>{v??'…'}</b><span>{l}</span><small className="muted">{d}</small><em style={{width:(of?Math.min(100,(v||0)/of*100):0)+'%'}}/></Link>)}</div>}
function Side(){const [t]=useData('timetable'),[F]=useData('faculty'),[R]=useData('rooms'),[H]=useData('disruptions/history')
  const open=H?.filter(h=>['Pending','No solution'].includes(h.status))||[],done=t?.filter(r=>statusOf(r)==='Completed').length||0,pct=t?.length?done/t.length*100:0
  const now=new Date().toTimeString().slice(0,5),live=t?.filter(r=>r.start_time<=now&&now<r.end_time)||[],today=new Date().toLocaleDateString('en-CA')
  const chips=(list,k,n)=><div className="flex flex-wrap gap-2 mb-3">{list?.map(x=>{const off=H?.some(h=>h.affected_date===today&&h.status!=='Rejected'&&h.resource_name===x[n]&&h.start_time<=now&&now<h.end_time),busy=live.some(r=>r[k]===x[n]);return <span key={x.id} className="pill" style={{opacity:off||busy?.55:1}}>{x[n]}: {off?'unavailable':busy?'busy':'free'}</span>})}</div>
  const top=F?.map(f=>[f.name,t?.filter(r=>r.faculty===f.name).length||0]).sort((a,b)=>b[1]-a[1])[0]
  return <><section className="card flex gap-4 items-center"><div className="donut" style={{background:`conic-gradient(#9333EA ${pct}%,#160B2B 0)`}}><span>{Math.round(pct)}%</span></div><div><h2>Day progress</h2><p className="muted">{done} of {t?.length||0} lectures completed</p>{top&&<p className="text-sm">Highest load: {top[0]}, {top[1]} lectures</p>}</div></section>
    <section className="card"><h2>Active disruptions</h2>{open.length?open.slice(0,3).map(h=><p key={h.id} className="mb-2">{h.description} <span className="pill">{h.status}</span></p>):<p className="muted">No open disruptions.</p>}<Link to="/assistant">Report a disruption</Link></section>
    <section className="card"><h2>Faculty availability</h2>{chips(F,'faculty','name')}<h2>Room availability</h2>{chips(R,'room','room_name')}</section></>}
function Rescheduling(){const [tick,set]=useState(0),[H]=useData('disruptions/history',tick),[sel,setSel]=useState(null),[msg,setMsg]=useState('')
  const act=async(path,id)=>{try{const r=await api('disruptions/'+path,{id});if(path==='suggest')setSel({id,...r});else{setSel(r.valid===false?{id,...r}:null);setMsg(r.message||'Done.')}set(x=>x+1)}catch(x){setMsg(x.message)}}
  return <><section className="card"><h2>Requests awaiting a decision</h2><p role="status">{msg}</p><Table data={H?.filter(h=>['Pending','No solution'].includes(h.status))} cols={[['Disruption',h=>h.description],['Window',h=>h.start_time+'-'+h.end_time],['Status',h=>h.status],['',h=><button className="btn" onClick={()=>{setMsg('');act('suggest',h.id)}}>Review</button>]]}/></section>
    {sel&&<section className="card space-y-3"><h2>Original and proposed</h2><Table data={sel.changes} cols={[['Lecture',c=>`${c.cls} ${c.subject} ${c.start}`],['Original',c=>c.old],['Proposed',c=>c.new],['Reason',c=>c.reason]]}/>
      <Slots key={sel.id} id={sel.id} done={()=>{setSel(null);setMsg('Lecture moved.');set(x=>x+1)}}/>
      {sel.unsolved.map(x=><p key={x}>Unresolved: {x}</p>)}<p>{sel.valid?'No conflicts found.':sel.message}</p>{sel.valid&&<button className="btn mr-2" onClick={()=>act('apply',sel.id)}>Approve</button>}<button className="field !w-auto" onClick={()=>act('reject',sel.id)}>Reject</button></section>}
    <Past/></>}
function Workload(){const [t,e]=useData('timetable'),[F]=useData('faculty'),[H]=useData('disruptions/history')
  const rows=t&&F?.map(f=>({...f,n:t.filter(r=>r.faculty===f.name).length}))
  const today=new Date().toLocaleDateString('en-CA')
  return <section className="card"><h2>Faculty workload today</h2><p className="muted text-sm">Overload means more than 3 lectures in a day.</p><Table data={rows} error={e} cols={[['Faculty',f=>f.name],['Lectures',f=>f.n],['Share',f=><div className="w-40 h-2 rounded bg-purple-950"><div className="h-2 rounded bg-purple-500" style={{width:(t.length?f.n/t.length*100:0)+'%'}}/></div>],['Availability',f=>H?.some(h=>h.affected_date===today&&h.resource_name===f.name&&h.status!=='Rejected')?'Disrupted':f.availability],['Load',f=><span className="pill">{f.n>3?'Overloaded':f.n?'Normal':'Free'}</span>]]}/></section>}
function Inbox({changed}){const [tick,set]=useState(0),[N,e]=useData('inbox',tick),[only,setOnly]=useState(false),[copied,setC]=useState()
  const read=id=>api('inbox/read',{id}).then(()=>{set(x=>x+1);changed()})
  return <section className="card space-y-2"><div className="flex justify-between flex-wrap gap-2"><h2>Notification center</h2><span><label className="mr-3"><input type="checkbox" onChange={x=>setOnly(x.target.checked)}/> Unread only</label><button className="field !w-auto" onClick={()=>read(null)}>Mark all read</button></span></div>{e}
    {N&&!N.filter(n=>!only||!n.seen).length&&<p className="muted text-center py-8">You are all caught up.</p>}
    {N?.filter(n=>!only||!n.seen).map(n=><article key={n.id} className="border-b border-purple-900 py-3"><b>{n.seen?'':'● '}Timetable change</b> <span className="muted text-xs">{n.created_at} UTC</span><p>{n.message}</p><button className="pill mr-2" onClick={()=>navigator.clipboard.writeText(n.message).then(()=>setC(n.id))}>{copied===n.id?'Copied':'Copy notice'}</button>{!n.seen&&<button className="pill" onClick={()=>read(n.id)}>Mark read</button>}</article>)}</section>}
export default function Shell(){
  const {pathname}=useLocation(),go=useNavigate(),[u,set]=useState(),[mini,setMini]=useState(false),[open,setOpen]=useState(false),[menu,setMenu]=useState(false),[q,setQ]=useState(''),[tick,setTick]=useState(0),[N]=useData('inbox',tick+pathname)
  useEffect(()=>{api('auth/me').then(set).catch(()=>go('/login'))},[])
  useEffect(()=>{setOpen(false);setMenu(false)},[pathname])
  if(!u)return <p className="p-8">Loading…</p>
  const home='/'+u.role.toLowerCase(),admin=u.role==='Administrator',out=()=>api('auth/logout',{}).then(()=>go('/login'))
  const pages=[[home,'Dashboard',LayoutDashboard,'AFS',<Dashboard u={u}/>],
    ['/timetable','Timetable Management',Calendar,'AFS',<><Daily key={location.search} admin={admin}/><Week/>{admin&&<Manage kind="lectures"/>}</>],
    ['/faculty-management','Faculty Management',Users,'AF',<><Resources only="faculty"/>{admin&&<Manage kind="faculty"/>}</>],
    ['/rooms','Classroom & Lab Management',DoorOpen,'AF',<><Resources only="rooms"/>{admin&&<Manage kind="rooms"/>}</>],
    ['/assistant','AI Disruption Assistant',Sparkles,'A',<div className="max-w-3xl"><Assistant done={()=>{}}/></div>],
    ['/rescheduling','Rescheduling Management',RefreshCw,'A',<Rescheduling/>],
    ['/notifications','Notifications',Bell,'AFS',<Inbox changed={()=>setTick(x=>x+1)}/>],
    ['/history','Disruption History',History,'A',<Past/>],
    ['/workload','Faculty Workload',BarChart3,'A',<Workload/>],
    ['/reports','Reports & Analytics',PieChart,'A',<Reports/>],
    ['/settings','Profile & Settings',Settings,'AFS',<Profile u={u} out={out}/>]].filter(p=>p[3].includes(u.role[0]))
  const unread=N?.filter(n=>!n.seen).length
  return <div className={`app ${mini?'mini':''} ${open?'open':''}`}>
    <aside><div className="logo mb-4"><Logo/></div>{pages.map(([to,l,I])=><NavLink key={to} to={to} end title={l} className="nav"><I size={18} className="shrink-0"/><span>{l}</span></NavLink>)}<div className="me"><button className="av">{u.full_name[0].toUpperCase()}</button><div><b className="text-sm">{u.full_name}</b><p className="muted text-xs">{u.role}</p></div></div></aside>
    <main><header><button aria-label="Toggle sidebar" onClick={()=>innerWidth<=800?setOpen(!open):setMini(!mini)}><Menu/></button><b className="mr-auto">{pages.find(p=>p[0]===pathname)?.[1]}</b>
      <form className="hide" onSubmit={e=>{e.preventDefault();go('/timetable?q='+encodeURIComponent(q))}}><input aria-label="Search timetable" placeholder="Search timetable" className="field" value={q} onChange={e=>setQ(e.target.value)}/></form>
      <Link to="/notifications" aria-label="Notifications" className="flex"><Bell size={20}/>{!!unread&&<span className="pill">{unread}</span>}</Link>
      <div className="relative"><button className="av" aria-label="Profile menu" onClick={()=>setMenu(!menu)}>{u.full_name[0].toUpperCase()}</button>{menu&&<div className="card absolute right-0 mt-2 w-52 !bg-[#21103D]"><b>{u.full_name}</b><p className="muted text-sm mb-2">{u.role}</p><Link className="block" to="/settings">Profile</Link><button onClick={out}>Logout</button></div>}</div></header>
      <Routes>{pages.map(p=><Route key={p[0]} path={p[0]} element={p[4]}/>)}<Route path="*" element={<Navigate to={home} replace/>}/></Routes></main></div>}
