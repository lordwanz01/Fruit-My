import json,sys,time
from common import *
s=session(); accts=[]
for i in range(int(sys.argv[1])):
    r=s.post(U+'/auth/v1/signup',json={'data':{}},headers={'apikey':K,'Content-Type':'application/json'},timeout=20)
    if r.status_code!=200: print('signup stopped',r.status_code,r.text[:120]); break
    a=r.json(); st,ms,d=rpc(s,'game_load',{},a['access_token'])
    accts.append({'id':a['user']['id'],'tok':a['access_token'],'rev':d['revision']})
json.dump(accts,open('accts.json','w')); print('created',len(accts)); print(','.join("'"+a['id']+"'" for a in accts))
