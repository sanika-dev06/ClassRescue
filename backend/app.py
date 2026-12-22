import os,re,sys,secrets,datetime,getpass,time,hashlib,smtplib
from email.message import EmailMessage
from functools import wraps
from flask import Flask,request,session,jsonify
from flask_cors import CORS
from werkzeug.security import generate_password_hash as hp,check_password_hash
from database import connect,init,today
from timetable_engine import suggest,validate
from ai_service import parse
app=Flask(__name__); app.secret_key=os.getenv('SECRET_KEY') or secrets.token_hex(32)
app.config.update(SESSION_COOKIE_SAMESITE='Lax',PERMANENT_SESSION_LIFETIME=datetime.timedelta(days=14))
CORS(app,origins=['http://localhost:5173'],supports_credentials=True)
init()
def q(sql,*a):
    c=connect(); r=[dict(x) for x in c.execute(sql,a)]; c.close(); return r
def err(m,code=400): return jsonify(error=m),code
OPEN={'inbox':('Faculty','Student'),'mark':('Faculty','Student'),'profile':('Faculty','Student'),'me':('Faculty','Student'),'timetable':('Faculty','Student'),'notes':('Faculty','Student'),'faculty':('Faculty',),'rooms':('Faculty',)}
def auth(f):
    @wraps(f)
    def w(*a,**k):
        init()
        u=q('select * from users where id=?',session.get('uid'))
        if not u or u[0]['password_hash'][-16:]!=session.get('v'): return err('Please sign in',401)
        if u[0]['role']!='Administrator' and u[0]['role'] not in OPEN.get(f.__name__,()): return err('Your role cannot do this',403)
        return f(*a,**k)
    return w
def user(): return q('select id,full_name,email,college_name,role from users where id=?',session['uid'])[0]
def body(): return request.get_json() or {}
def weak(p): return len(p)<8 or not re.search('[A-Za-z]',p) or not re.search(r'\d',p)
RULE='Password needs 8+ characters with a letter and a number'
@app.post('/api/auth/register')
def register():
    d={k:str(v) for k,v in body().items()}
    name,email,pw,role=d.get('full_name','').strip(),d.get('email','').strip().lower(),d.get('password',''),d.get('role','')
    if not name or not email or not d.get('college_name','').strip(): return err('Enter your name, email and college')
    if not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+',email): return err('Enter a valid email')
    if weak(pw): return err(RULE)
    if pw!=d.get('confirm'): return err('Passwords do not match')
    if role not in ('Administrator','Faculty','Student'): return err('Choose a role')
    if role=='Administrator' and q("select 1 from users where role='Administrator'"):
        code=os.getenv('ADMIN_CODE')
        if not code or d.get('admin_code')!=code: return err('An administrator already exists. A valid admin code is required.',403)
    if q('select 1 from users where email=?',email): return err('That email is already registered',409)
    q('insert into users(full_name,email,college_name,password_hash,role) values(?,?,?,?,?)',name,email,d.get('college_name','').strip(),hp(pw),role)
    return jsonify(message='Account created. Sign in to continue.')
@app.post('/api/auth/login')
def login():
    d=body(); u=q('select * from users where email=?',str(d.get('email','')).strip().lower())
    if not u or not check_password_hash(u[0]['password_hash'],str(d.get('password',''))): return err('Wrong email or password',401)
    session.clear(); session.update(uid=u[0]['id'],v=u[0]['password_hash'][-16:]); session.permanent=bool(d.get('remember'))
    return jsonify(role=u[0]['role'])
def digest(t): return hashlib.sha256(t.encode()).hexdigest()
def deliver(to,link):
    host=os.getenv('SMTP_HOST')
    if not host: print('PASSWORD RESET for',to,link,flush=True); return
    m=EmailMessage(); m['Subject']='ClassRescue password reset'; m['From']=os.getenv('SMTP_USER'); m['To']=to; m.set_content(link)
    try:
        with smtplib.SMTP(host,587,timeout=10) as s: s.starttls(); s.login(os.getenv('SMTP_USER'),os.getenv('SMTP_PASSWORD')); s.send_message(m)
    except Exception as e: print('Email failed:',type(e).__name__)
@app.post('/api/auth/forgot')
def forgot():
    init(); email=str(body().get('email','')).strip().lower(); u=q('select id from users where email=?',email)
    if u:
        t=secrets.token_urlsafe(32)
        q('delete from resets where user_id=?',u[0]['id'])
        q('insert into resets values(?,?,?)',digest(t),u[0]['id'],time.time()+1800)
        deliver(email,os.getenv('APP_URL','http://localhost:5173')+'/reset#'+t)
    how='Check your email.' if os.getenv('SMTP_HOST') else 'Email is not configured: the server administrator can get the link from the Flask terminal.'
    return jsonify(message='If that account exists, a reset link was created. '+how)
@app.post('/api/auth/reset')
def reset():
    d=body(); pw=str(d.get('password',''))
    if weak(pw): return err(RULE)
    if pw!=d.get('confirm'): return err('Passwords do not match')
    h=digest(str(d.get('token','')))
    r=q('select user_id from resets where token_hash=? and expires>?',h,time.time())
    if not r: return err('This reset link is invalid or expired')
    q('update users set password_hash=? where id=?',hp(pw),r[0]['user_id']); q('delete from resets where token_hash=?',h)
    return jsonify(message='Password changed. Sign in.')
@app.post('/api/auth/logout')
def logout(): session.clear(); return jsonify(ok=True)
@app.get('/api/auth/me')
@app.get('/api/settings')
@auth
def me(): return jsonify(user())
TT='''select t.*,c.class_name,f.name faculty,r.room_name room,of.name old_faculty,orr.room_name old_room from timetable t join classes c on c.id=class_id join faculty f on f.id=faculty_id join rooms r on r.id=room_id join faculty of on of.id=orig_faculty_id join rooms orr on orr.id=orig_room_id'''
@app.get('/api/timetable')
@auth
def timetable(): return jsonify(q(TT+' where date=? order by start_time',request.args.get('date',today())))
@app.get('/api/faculty')
@auth
def faculty(): return jsonify(q('select * from faculty'))
@app.get('/api/rooms')
@auth
def rooms(): return jsonify(q('select * from rooms'))
@app.get('/api/notifications')
@auth
def notes(): return jsonify(q('select * from notifications order by id desc'))
@app.get('/api/disruptions/history')
@auth
def history():
    H=q('select * from disruptions order by id desc')
    for d in H: d['changes']=q('''select coalesce(a.name,'')||' to '||coalesce(b.name,'') faculty,x.room_name||' to '||y.room_name room,c.class_name,t.subject,h.old_faculty_id!=h.new_faculty_id fchg from change_history h join timetable t on t.id=timetable_id join classes c on c.id=class_id join faculty a on a.id=old_faculty_id join faculty b on b.id=new_faculty_id join rooms x on x.id=old_room_id join rooms y on y.id=new_room_id where disruption_id=?''',d['id'])
    return jsonify(H)
@app.get('/api/dashboard')
@auth
def dashboard():
    D=q('select * from disruptions where affected_date=?',today()); off={d['resource_name'] for d in D if d['status']!='Rejected'}
    return jsonify(classes=len(q('select 1 from timetable where date=?',today())),active=sum(d['status'] in ('Pending','No solution') for d in D),
      faculty=sum(f['name'] not in off for f in q('select * from faculty')),rooms=sum(r['room_name'] not in off for r in q('select * from rooms')))
@app.post('/api/disruptions/analyze')
@auth
def analyze():
    text=str(body().get('text','')).strip()
    if not text: return err('Describe the disruption')
    F=[f['name'] for f in q('select * from faculty')]
    d=parse(text,F+[r['room_name'] for r in q('select * from rooms')])
    if 'clarify' in d: return jsonify(d)
    d.update(disruption_type='faculty' if d['resource_name'] in F else 'room',affected_date=today(),description=text)
    c=connect()
    d['id']=c.execute("insert into disruptions(description,disruption_type,resource_name,start_time,end_time,affected_date,status) values(?,?,?,?,?,?,'Pending')",[d[k] for k in ('description','disruption_type','resource_name','start_time','end_time','affected_date')]).lastrowid
    c.close(); return jsonify(d)
def run(apply):
    c=connect()
    try:
        c.execute('begin immediate')
        d=c.execute("select * from disruptions where id=? and status not in ('Resolved','Rejected')",(body().get('id'),)).fetchone()
        if not d: return err('Disruption not found or already resolved',404)
        p=suggest(c,d)
        if not p['valid']:
            c.execute("update disruptions set status='No solution' where id=?",(d['id'],))
            p['message']='No valid replacement available without creating timetable conflicts.'
        elif apply:
            for x in p['changes']:
                t=dict(c.execute('select * from timetable where id=?',(x['id'],)).fetchone())
                n={**t,x['key']:x['new_id']}
                c.execute("update timetable set faculty_id=?,room_id=?,status='Modified' where id=?",(n['faculty_id'],n['room_id'],x['id']))
                c.execute('insert into change_history(disruption_id,timetable_id,old_faculty_id,new_faculty_id,old_room_id,new_room_id) values(?,?,?,?,?,?)',(d['id'],x['id'],t['faculty_id'],n['faculty_id'],t['room_id'],n['room_id']))
                msg=f"Class {x['cls']} - {x['subject']}: today's {x['start']}-{x['end']} session: {x['new']} replaces {x['old']}."
                c.execute('insert into notifications(class_id,message) values(?,?)',(x['class_id'],msg))
            c.execute("update disruptions set status='Resolved' where id=?",(d['id'],))
        c.execute('commit'); return jsonify(p)
    finally:
        if c.in_transaction: c.execute('rollback')
        c.close()
@app.post('/api/disruptions/suggest')
@auth
def sug(): return run(False)
@app.post('/api/disruptions/apply')
@auth
def app_(): return run(True)
@app.post('/api/timetable/validate')
@auth
def val():
    c=connect(); v=validate(c,[dict(x) for x in c.execute('select * from timetable where date=?',(today(),))],today()); c.close()
    return jsonify(passed=not v,conflicts=v)
@app.put('/api/timetable/<int:i>')
@auth
def edit(i):
    c=connect()
    try:
        c.execute('begin immediate')
        rows=[dict(x) for x in c.execute('select * from timetable where date=?',(today(),))]
        e=next((x for x in rows if x['id']==i),None)
        if not e: return err('Entry not found',404)
        e.update({k:int(v) for k,v in body().items() if k in ('faculty_id','room_id')})
        try: v=validate(c,rows,today())
        except KeyError: return err('Unknown faculty or room')
        if v: return jsonify(error=v[0]['type']+': '+v[0]['explanation'],conflicts=v),409
        c.execute("update timetable set faculty_id=?,room_id=?,status='Modified' where id=?",(e['faculty_id'],e['room_id'],i)); c.execute('commit'); return jsonify(ok=True)
    finally:
        if c.in_transaction: c.execute('rollback')
        c.close()
import manage
manage.register(app,auth,body,err)
if __name__=='__main__':
    if sys.argv[1:2]==['reset']:
        q('update users set password_hash=? where email=?',hp(getpass.getpass('New password: ')),sys.argv[2].lower()); print('Done')
    else: app.run(port=5000)
