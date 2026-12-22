import sqlite3, datetime, os
DB=os.path.join(os.path.dirname(__file__),'classrescue.db')
def connect():
    c=sqlite3.connect(DB,timeout=10,isolation_level=None); c.row_factory=sqlite3.Row; return c
def today(): return datetime.date.today().isoformat()
def init():
    c=connect()
    c.executescript('''
create table if not exists users(id integer primary key,full_name,email unique,college_name,password_hash);
create table if not exists faculty(id integer primary key,name,subjects,availability);
create table if not exists rooms(id integer primary key,room_name,room_type,capacity int,availability);
create table if not exists classes(id integer primary key,class_name,strength int);
create table if not exists timetable(id integer primary key,class_id,subject,faculty_id,room_id,start_time,end_time,date,status,orig_faculty_id,orig_room_id);
create table if not exists disruptions(id integer primary key,description,disruption_type,resource_name,start_time,end_time,affected_date,status,created_at default current_timestamp);
create table if not exists change_history(id integer primary key,disruption_id,timetable_id,old_faculty_id,new_faculty_id,old_room_id,new_room_id,created_at default current_timestamp);
create table if not exists notifications(id integer primary key,class_id,message,created_at default current_timestamp);''')
    cols=[r['name'] for r in c.execute('pragma table_info(users)')]
    if 'role' not in cols: c.execute("alter table users add column role text default 'Administrator'")
    c.execute('create table if not exists reads(user_id,note_id,unique(user_id,note_id))')
    c.execute('create table if not exists resets(token_hash primary key,user_id,expires real)')
    if not c.execute('select 1 from faculty').fetchone():
        for n,s in [('Patil','DSA'),('Kulkarni','DBMS,DBMS Lab'),('Joshi','Mathematics'),('Deshmukh','DSA,DBMS'),('Shinde','Mathematics,DBMS Lab')]:
            c.execute('insert into faculty(name,subjects,availability) values(?,?,?)',(n,s,'09:00-17:00'))
        for n,t,k in [('Room 301','classroom',70),('Room 302','classroom',70),('Room 303','classroom',70),('Lab 1','lab',40),('Lab 2','lab',40)]:
            c.execute('insert into rooms(room_name,room_type,capacity,availability) values(?,?,?,?)',(n,t,k,'09:00-17:00'))
        c.execute("insert into classes(class_name,strength) values('SY-A',40),('SY-B',38)")
    # seed a timetable for each new day
    if not c.execute('select 1 from timetable where date=?',(today(),)).fetchone():
        for cl,s,f,r,a,b in [(1,'DSA',1,1,'09:00','10:00'),(2,'DBMS',2,2,'10:00','11:00'),(2,'DSA',1,2,'11:00','12:00'),(1,'Mathematics',3,3,'12:00','13:00'),(2,'DBMS Lab',2,4,'13:00','14:00'),(1,'DBMS Lab',5,5,'14:00','15:00')]:
            c.execute("insert into timetable(class_id,subject,faculty_id,room_id,start_time,end_time,date,status,orig_faculty_id,orig_room_id) values(?,?,?,?,?,?,?,'Scheduled',?,?)",(cl,s,f,r,a,b,today(),f,r))
    c.close()
