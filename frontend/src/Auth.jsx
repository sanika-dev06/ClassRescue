import {useState,useEffect} from 'react'
import {Link,useLocation,useNavigate} from 'react-router-dom'
import {GraduationCap,Eye,EyeOff,Mail,Lock,User,Landmark,Users,KeyRound,ArrowRight,UserPlus} from 'lucide-react'
import {api} from './App'
import './auth.css'
export const Logo=()=> <div className="text-center"><GraduationCap size={52} className="mx-auto" color="#C084FC"/><div className="text-3xl font-bold">Class<span style={{color:'#C084FC'}}>Rescue</span></div><div className="muted text-sm">AI Timetable Intelligence</div></div>
export default function Auth(){
  const {pathname,hash}=useLocation(),go=useNavigate(),page=pathname.slice(1)
  const [f,set]=useState({remember:true}),[note,setNote]=useState(null),[show,setShow]=useState({}),[busy,setBusy]=useState(false)
  useEffect(()=>{set({remember:true});setShow({})},[page])
  const reg=page==='register',login=page==='login',reset=page==='reset'
  const on=k=>e=>set({...f,[k]:e.target.value})
  const input=(k,ph,I,type='text')=><label className="in"><I size={22}/><input aria-label={ph} placeholder={ph} required type={show[k]?'text':type} value={f[k]||''} onChange={on(k)}/>
    {type==='password'&&<button type="button" aria-label="Show or hide password" onClick={()=>setShow({...show,[k]:!show[k]})}>{show[k]?<Eye size={20}/>:<EyeOff size={20}/>}</button>}</label>
  async function submit(e){e.preventDefault();setNote(null);setBusy(true)
    try{const r=await api('auth/'+page,reset?{...f,token:hash.slice(1)}:f)
      if(login)go('/'+r.role.toLowerCase())
      else{if(reg||reset)go('/login');setNote({ok:true,text:r.message})}}
    catch(x){setNote({text:x.message})}
    setBusy(false)}
  return <main className="scene"><div className="side"></div><div className="side r"></div><div className="tl">SMART CAMPUS.<br/>SMARTER SOLUTIONS.</div><div className="tr">ClassRescue<small>Powered by AI</small></div><div className="bl">Detect Disruptions  |  Optimize Timetable  |  Notify Students</div><div className="br">Smarter Timetable. Smoother Campus.</div>
    <form onSubmit={submit} className="card2"><svg width="100" height="70" viewBox="0 0 24 17" fill="#9333EA" style={{display:'block',margin:'auto'}}><path d="M12 0 0 5l12 5 9-3.8V12h1.5V5zM5 9v5c4 3 10 3 14 0V9l-7 3z"/></svg><div className="brand">Class<span>Rescue</span></div><div className="sub">AI Timetable Intelligence</div>
      <h1>{reg?<>Create your <span>account</span></>:login?<>Welcome <span>back</span></>:reset?'New password':'Forgot password'}</h1>
      <p className="sub">{reg?'Join ClassRescue and bring smart solutions to your campus.':login?'Sign in to manage your college timetable with the power of AI.':'Recover access to your account.'}</p>
      {reg&&input('full_name','Full Name',User)}{!reset&&input('email',reg?'College Email Address':'Enter your college email',Mail,'email')}
      {reg&&input('college_name','College / Institution Name',Landmark)}
      {page!=='forgot'&&input('password',reg?'Create Password':reset?'New Password':'Enter your password',Lock,'password')}
      {(reg||reset)&&input('confirm','Confirm Password',Lock,'password')}
      {reg&&<label className="in"><Users size={22}/><select aria-label="Role" required value={f.role||''} onChange={on('role')}><option value="">Select Role</option><option>Administrator</option><option>Faculty</option><option>Student</option></select></label>}
      {reg&&f.role==='Administrator'&&<label className="in"><KeyRound size={22}/><input type="password" aria-label="Admin code" placeholder="Admin code (not for first admin)" onChange={on('admin_code')}/></label>}
      {login&&<div className="row"><label><input type="checkbox" checked={!!f.remember} style={{accentColor:'#9333EA'}} onChange={e=>set({...f,remember:e.target.checked})}/> Remember me</label><Link className="lnk" to="/forgot">Forgot password?</Link></div>}
      {note&&<p role="alert" style={{color:note.ok?'#22C55E':'#FCA5A5'}}>{note.text}</p>}
      <button className="go" disabled={busy}>{reg?<UserPlus size={20} className="inline mr-3"/>:<ArrowRight size={20} className="inline mr-3"/>}{busy?'Please wait…':reg?'Create Account':login?'Sign In':reset?'Change password':'Send reset link'}</button>
      <div className="sub">{login?"Don't have an account? ":reg?'Already have an account? ':''}<Link className="lnk" to={login?'/register':'/login'}>{login?'Create account':'Sign in'}</Link></div>
    </form></main>}
