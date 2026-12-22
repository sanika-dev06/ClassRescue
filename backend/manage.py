import re,datetime
from flask import request,jsonify,session
from database import connect,today
from timetable_engine import validate
TABLES={'faculty':('faculty',['name','subjects','availability']),'rooms':('rooms',['room_name','room_type','capacity','availability']),'lectures':('timetable',['class_id','subject','faculty_id','room_id','start_time','end_time','date'])}
HM=r'([01]\d|2[0-3]):[0-5]\d'
class Bad(Exception): pass
def now(): return datetime.datetime.now().strftime('%H:%M')
def free_slots(c,d):
    rows=[dict(r) for r in c.execute('select * from timetable where date=?',(d['affected_date'],))]
    key,table,col=('faculty_id','faculty','name') if d['disruption_type']=='faculty' else ('room_id','rooms','room_name')
    res=c.execute(f'select id from {table} where {col}=?',(d['resource_name'],)).fetchone()
    out=[]
    for e in rows:
        if not res or e[key]!=res[0] or not (e['start_time']<d['end_time'] and d['start_time']<e['end_time']): continue
        cls=c.execute('select class_name from classes where id=?',(e['class_id'],)).fetchone()[0]
        length=int(e['end_time'][:2])-int(e['start_time'][:2])
        for h in range(9,18-max(length,1)):
            a,b=f'{h:02}:00',f'{h+length:02}:00'
            if a<=now() or a==e['start_time'] or d['affected_date']!=today(): continue
            trial=[x for x in rows if x is not e]+[{**e,'start_time':a,'end_time':b}]
            if not any(e['id'] in v['entries'] for v in validate(c,trial,d['affected_date'])):
                out.append(dict(lecture=e['id'],class_id=e['class_id'],label=f"{cls} {e['subject']}",old=e['start_time'],start=a,end=b))
    return out
def check(kind,d):
    if any(not str(v).strip() for v in d.values()): raise Bad('Fill in every field')
    if kind=='lectures':
        for k in ('class_id','faculty_id','room_id'): d[k]=int(d[k])
        if not all(re.fullmatch(HM,d[k]) for k in ('start_time','end_time')) or d['start_time']>=d['end_time']: raise Bad('Use HH:MM and end after start')
        if not re.fullmatch(r'\d{4}-\d\d-\d\d',d['date']) or d['date']<today(): raise Bad('Date must be today or later, as YYYY-MM-DD')
        return
    if not re.fullmatch(HM+'-'+HM,d['availability']): raise Bad('Availability looks like 09:00-17:00')
    if not re.fullmatch(r'[A-Za-z0-9 ]+',d.get('name',d.get('room_name'))): raise Bad('Name: letters, numbers and spaces only')
    if kind=='rooms':
        d['capacity']=int(d['capacity'])
        if d['room_type'] not in ('classroom','lab') or d['capacity']<1: raise Bad('Type is classroom or lab, capacity above 0')
def register(app,auth,body,err):
    def tx(fn):
        c=connect()
        try:
            c.execute('begin immediate'); fn(c); c.execute('commit'); return jsonify(ok=True)
        except Bad as e: return err(str(e),409)
        except (ValueError,KeyError,TypeError): return err('Invalid values')
        finally:
            if c.in_transaction: c.execute('rollback')
            c.close()
    def used(c,kind,i):
        if kind=='lectures': return c.execute('select 1 from change_history where timetable_id=?',(i,)).fetchone()
        x='faculty' if kind=='faculty' else 'room'
        return c.execute(f'select 1 from timetable where {x}_id=? or orig_{x}_id=? union select 1 from change_history where old_{x}_id=? or new_{x}_id=?',(i,)*4).fetchone()
    @app.route('/api/manage/<kind>',methods=['GET','POST'])
    @auth
    def manage(kind):
        if kind not in TABLES: return err('Not found',404)
        table,cols=TABLES[kind]
        if request.method=='GET':
            c=connect(); rows=[dict(r) for r in c.execute(f'select * from {table}'+(' where date>=? order by date,start_time' if kind=='lectures' else ''),(today(),) if kind=='lectures' else ())]; c.close(); return jsonify(rows)
        def save(c):
            b=body(); d={k:b[k] for k in cols}; check(kind,d); i=b.get('id')
            if kind=='lectures':
                rows=[dict(r) for r in c.execute('select * from timetable where date=?',(d['date'],)) if r['id']!=i]
                v=[x for x in validate(c,rows+[{**d,'id':-1}],d['date']) if -1 in x['entries']]
                if v: raise Bad(v[0]['type']+': '+v[0]['explanation'])
            elif i:
                n=cols[0]; old=c.execute(f'select {n} from {table} where id=?',(i,)).fetchone()[0]
                if old!=d[n] and c.execute('select 1 from disruptions where resource_name=?',(old,)).fetchone(): raise Bad('Cannot rename: it appears in disruption history')
            if i: c.execute(f"update {table} set {','.join(k+'=?' for k in cols)}"+(",status='Modified'" if kind=='lectures' else '')+' where id=?',[*d.values(),i])
            else:
                if kind=='lectures': d.update(status='Scheduled',orig_faculty_id=d['faculty_id'],orig_room_id=d['room_id'])
                c.execute(f"insert into {table}({','.join(d)}) values({','.join('?'*len(d))})",list(d.values()))
            if kind!='lectures':
                for (day,) in c.execute('select distinct date from timetable where date>=?',(today(),)).fetchall():
                    v=validate(c,[dict(r) for r in c.execute('select * from timetable where date=?',(day,))],day)
                    if v: raise Bad('This change would break the timetable: '+v[0]['explanation'])
        return tx(save)
    @app.post('/api/manage/<kind>/<int:i>/delete')
    @auth
    def delete(kind,i):
        if kind not in TABLES: return err('Not found',404)
        def go(c):
            if used(c,kind,i): raise Bad('In use by the timetable or history, so it cannot be deleted')
            c.execute(f'delete from {TABLES[kind][0]} where id=?',(i,))
        return tx(go)
    @app.post('/api/disruptions/reject')
    @auth
    def reject():
        return tx(lambda c:c.execute("update disruptions set status='Rejected' where id=? and status!='Resolved'",(body().get('id'),)))
    @app.get('/api/inbox')
    @auth
    def inbox():
        c=connect(); r=[dict(x) for x in c.execute('select n.*,r.note_id is not null as seen from notifications n left join reads r on r.note_id=n.id and r.user_id=? order by n.id desc',(session['uid'],))]; c.close(); return jsonify(r)
    @app.post('/api/inbox/read')
    @auth
    def mark():
        i=body().get('id')
        return tx(lambda c:c.execute('insert or ignore into reads select ?,id from notifications where ? is null or id=?',(session['uid'],i,i)))
    def open_case(c):
        d=c.execute("select * from disruptions where id=? and status in ('Pending','No solution')",(body().get('id'),)).fetchone()
        if not d: raise Bad('Request is already closed')
        return d
    @app.post('/api/disruptions/slots')
    @auth
    def slots():
        c=connect()
        try: return jsonify(free_slots(c,open_case(c)))
        except Bad as e: return err(str(e),404)
        finally: c.close()
    @app.post('/api/disruptions/move')
    @auth
    def move():
        def go(c):
            d=open_case(c); b=body()
            s=next((x for x in free_slots(c,d) if x['lecture']==b.get('lecture') and x['start']==b.get('start')),None)
            if not s: raise Bad('That slot is no longer free')
            t=c.execute('select * from timetable where id=?',(s['lecture'],)).fetchone()
            c.execute("update timetable set start_time=?,end_time=?,status='Modified' where id=?",(s['start'],s['end'],t['id']))
            c.execute('insert into change_history(disruption_id,timetable_id,old_faculty_id,new_faculty_id,old_room_id,new_room_id) values(?,?,?,?,?,?)',(d['id'],t['id'],t['faculty_id'],t['faculty_id'],t['room_id'],t['room_id']))
            c.execute('insert into notifications(class_id,message) values(?,?)',(s['class_id'],f"Class {s['label']}: today's lecture moves from {s['old']} to {s['start']}-{s['end']}."))
            if not free_slots(c,d) and not any(x[0] for x in c.execute('select 1 from timetable where date=? and (faculty_id in (select id from faculty where name=?) or room_id in (select id from rooms where room_name=?)) and start_time<? and end_time>?',(d['affected_date'],d['resource_name'],d['resource_name'],d['end_time'],d['start_time']))):
                c.execute("update disruptions set status='Resolved' where id=?",(d['id'],))
        return tx(go)
    @app.post('/api/profile')
    @auth
    def profile():
        n,col=(str(body().get(k,'')).strip() for k in ('full_name','college_name'))
        if not n or not col: return err('Name and college are required')
        return tx(lambda c:c.execute('update users set full_name=?,college_name=? where id=?',(n,col,session['uid'])))
