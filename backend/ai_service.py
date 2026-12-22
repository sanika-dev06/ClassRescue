import os,re,json,urllib.request
def clock(h,m,ap):
    h=int(h)
    if ap=='pm' and h<12: h+=12
    elif not ap and h<8: h+=12
    return f'{h:02}:{int(m or 0):02}'
T=r'(\d{1,2})(?::(\d\d))?\s*(am|pm)?'
def fallback(text,names):
    t=text.lower()
    if re.search(r'tomorrow|yesterday|next |monday|tuesday|wednesday|thursday|friday|saturday',t):
        return {'clarify':'Only disruptions for today are supported. Is this about today?'}
    found=[n for n in names if re.search(r'\b'+n.lower()+r'\b',t)]
    if len(found)!=1: return {'clarify':'Name exactly one faculty member, room or lab.'}
    a,b='00:00','23:59'
    if m:=re.search(r'from\s+'+T+r'\s+(?:to|till|until)\s+'+T,t): a,b=clock(*m.group(1,2,3)),clock(*m.group(4,5,6))
    elif m:=re.search(r'after\s+'+T,t): a=clock(*m.group(1,2,3))
    elif 'after lunch' in t: a='13:00'
    elif re.search(r'\d\s*(am|pm)|before|morning|afternoon',t): return {'clarify':'Give the time as "from 10 AM to 12 PM" or "after 11 AM".'}
    return dict(resource_name=found[0],start_time=a,end_time=b,explanation='Parsed by rules. No time given means the whole day.',confidence=0.8)
def parse(text,names):
    key,model=os.getenv('GEMINI_API_KEY'),os.getenv('GEMINI_MODEL')
    if key and model:
        try:
            prompt=f'Return JSON with disruption_type,resource_name,start_time,end_time (24h HH:MM, whole day 00:00-23:59),affected_date,explanation,confidence. resource_name must be one of {names}. If unclear or not today, return {{"clarify":"question"}}. Message: {text}'
            body=json.dumps({'contents':[{'parts':[{'text':prompt}]}],'generationConfig':{'responseMimeType':'application/json'}}).encode()
            req=urllib.request.Request(f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',body,{'Content-Type':'application/json','x-goog-api-key':key})
            d=json.load(urllib.request.urlopen(req,timeout=15))
            d=json.loads(d['candidates'][0]['content']['parts'][0]['text'])
            if 'clarify' in d: return d
            ok=lambda x:re.fullmatch(r'([01]\d|2[0-3]):[0-5]\d',x)
            if d['resource_name'] in names and ok(d['start_time']) and ok(d['end_time']) and d['start_time']<d['end_time']: return d
        except Exception as e: print('Gemini failed, using fallback:',type(e).__name__)
    return fallback(text,names)
