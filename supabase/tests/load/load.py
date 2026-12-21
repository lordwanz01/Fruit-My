# Load test against Fruit My SG with 30 test accounts (is_test=true).
import json, sys, time, random, threading, uuid, statistics as st
from concurrent.futures import ThreadPoolExecutor
from common import *
accts=json.load(open('accts.json'))
for a in accts: a['lock']=threading.Lock(); a['next']=0
tl=threading.local()
def S():
    if not hasattr(tl,'s'): tl.s=session()
    return tl.s
stats={}; slock=threading.Lock()
def rec(kind,code,ms,app):
    with slock:
        d=stats.setdefault(kind,{'ms':[],'http':0,'app':0,'n':0})
        d['n']+=1; d['ms'].append(ms)
        if code>=500 or code in (0,429,408): d['http']+=1
        elif app: d['app']+=1
WEIGHTS=[('roll',35),('chat_recent',25),('game_load',10),('heartbeat',10),('server_status',10),('leaderboard',5),('jetty_load',5)]
def pick():
    r=random.uniform(0,100)
    for k,w in WEIGHTS:
        r-=w
        if r<=0: return k
    return 'chat_recent'
def job(kind):
    a=random.choice(accts)
    try:
        if kind=='roll':
            free=[x for x in accts if time.time()>=x['next'] and not x['lock'].locked()]
            if not free: kind='chat_recent'
            else:
                a=random.choice(free)
                with a['lock']:
                    c,ms,d=rpc(S(),'game_action',{'p_type':'roll','p_revision':a['rev'],'p_args':{'compact':True},'p_request':str(uuid.uuid4())},a['tok'])
                    if isinstance(d,dict) and d.get('revision'): a['rev']=d['revision']
                    a['next']=time.time()+3.05
                    rec('roll',c,ms,not isinstance(d,dict) or bool(d.get('error')))
                    if isinstance(d,dict) and d.get('code')=='conflict':
                        c2,ms2,d2=rpc(S(),'game_load',{},a['tok']); a['rev']=d2.get('revision',a['rev'])
                return
        if kind=='chat_recent': c,ms,d=rpc(S(),'chat_recent',{'p_after':0,'p_after_rare':0},a['tok'])
        elif kind=='game_load': c,ms,d=rpc(S(),'game_load',{},a['tok'])
        elif kind=='heartbeat': c,ms,d=rpc(S(),'heartbeat',{},a['tok'])
        elif kind=='server_status': c,ms,d=rpc(S(),'server_status',{})
        elif kind=='leaderboard': c,ms,d=rpc(S(),'leaderboard',{'p_board':random.choice(['income','rolls','collection','pets','richest','jetty'])},a['tok'])
        elif kind=='jetty_load': c,ms,d=rpc(S(),'jetty',{'p_action':'load','p_args':{'request':str(uuid.uuid4())}},a['tok'])
        rec(kind,c,ms,isinstance(d,dict) and bool(d.get('error')))
    except Exception as e:
        rec(kind,0,20000,False)
def stage(rate,secs,pool):
    global stats; stats={}
    t0=time.time(); n=0; futs=[]
    while time.time()-t0<secs:
        futs.append(pool.submit(job,pick())); n+=1
        time.sleep(max(0,t0+n/rate-time.time()))
    for f in futs: f.result()
    el=time.time()-t0; allms=[m for d in stats.values() for m in d['ms']]; allms.sort()
    q=lambda p: allms[min(len(allms)-1,int(p*len(allms)))]
    http=sum(d['http'] for d in stats.values()); app=sum(d['app'] for d in stats.values())
    print(f'rate {rate:>4}/s  sent {n:>5} in {el:4.0f}s  p50 {q(.5):6.0f} ms  p95 {q(.95):6.0f} ms  p99 {q(.99):6.0f} ms  max {allms[-1]:6.0f}  http-fail {http}  app-err {app}')
    for k,d in sorted(stats.items()):
        ms=sorted(d['ms']); print(f'   {k:<13} n={d["n"]:<5} p50={ms[len(ms)//2]:5.0f} p95={ms[int(.95*(len(ms)-1))]:6.0f} http-fail={d["http"]} app-err={d["app"]}')
    sys.stdout.flush()
pool=ThreadPoolExecutor(400)
for rate in [int(x) for x in sys.argv[1].split(',')]: stage(rate,int(sys.argv[2]),pool)
