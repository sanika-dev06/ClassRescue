def overlap(a,b,x,y): return a<y and x<b

def validate(c,rows,date):
    """Check a whole day's proposed schedule, independent of AI."""
    F={r['id']:r for r in c.execute('select * from faculty')}
    R={r['id']:r for r in c.execute('select * from rooms')}
    K={r['id']:r for r in c.execute('select * from classes')}
    D=c.execute('select * from disruptions where affected_date=? and status!=\'Rejected\'',(date,)).fetchall()
    out=[]
    def bad(kind,ids,why): out.append(dict(type=kind,entries=ids,explanation=why))
    for i,e in enumerate(rows):
        for o in rows[i+1:]:
            if overlap(e['start_time'],e['end_time'],o['start_time'],o['end_time']):
                for key,label in (('faculty_id','Teacher clash'),('class_id','Class clash'),('room_id','Room clash')):
                    if e[key]==o[key]: bad(label,[e['id'],o['id']],f"Both entries overlap at {o['start_time']}")
        f,r=F[e['faculty_id']],R[e['room_id']]
        for res,name in ((f,f['name']),(r,r['room_name'])):
            a,b=res['availability'].split('-')
            if e['start_time']<a or e['end_time']>b: bad('Availability',[e['id']],f'{name} is outside working hours')
            if any(d['resource_name']==name and overlap(e['start_time'],e['end_time'],d['start_time'],d['end_time']) for d in D):
                bad('Unavailable resource',[e['id']],f'{name} is unavailable')
        if e['subject'] not in f['subjects'].split(','): bad('Subject suitability',[e['id']],f"{f['name']} cannot teach {e['subject']}")
        if (r['room_type']=='lab')!=e['subject'].endswith('Lab'): bad('Lab requirement',[e['id']],f"{r['room_name']} is the wrong room type")
        if r['capacity']<K[e['class_id']]['strength']: bad('Capacity',[e['id']],f"{r['room_name']} is too small")
    return out

def suggest(c,d):
    date=d['affected_date']
    rows=[dict(x) for x in c.execute('select * from timetable where date=? order by start_time',(date,))]
    F=c.execute('select * from faculty').fetchall(); R=c.execute('select * from rooms').fetchall()
    K={r['id']:r for r in c.execute('select * from classes')}
    fac=next((f for f in F if f['name']==d['resource_name']),None)
    room=next((r for r in R if r['room_name']==d['resource_name']),None)
    key,old,pool=('faculty_id',fac,F) if fac else ('room_id',room,R)
    changes=[];unsolved=[]
    for e in rows:
        if e[key]!=old['id'] or not overlap(e['start_time'],e['end_time'],d['start_time'],d['end_time']): continue
        load=lambda p:sum(x[key]==p['id'] for x in rows)
        ranked=sorted(pool,key=lambda p:(load(p),0 if fac else p['capacity'],p['id']))
        before=e[key]
        for p in ranked:
            if p['id']==before: continue
            e[key]=p['id']
            if not any(e['id'] in v['entries'] for v in validate(c,rows,date)):
                name=(lambda x:x['name'] if fac else x['room_name'])
                changes.append(dict(id=e['id'],class_id=e['class_id'],cls=K[e['class_id']]['class_name'],subject=e['subject'],start=e['start_time'],end=e['end_time'],key=key,old_id=before,new_id=p['id'],old=name(old),new=name(p),
                  reason=f"{name(p)} is free, suitable, and has the lightest load among valid options."));break
        else:
            e[key]=before; unsolved.append(f"{K[e['class_id']]['class_name']} {e['subject']} {e['start_time']}-{e['end_time']}")
    conflicts=validate(c,rows,date)
    return dict(changes=changes,unsolved=unsolved,conflicts=conflicts,valid=not unsolved and not conflicts)
