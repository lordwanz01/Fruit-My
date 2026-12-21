import json, uuid, time, requests
U='https://mlpqzcunxegueugcydkx.supabase.co'; K='sb_publishable_QQgxDf7-qxps9HdmOK9ZSg_BJmzKQYR'
def session():
    s=requests.Session(); a=requests.adapters.HTTPAdapter(pool_connections=4,pool_maxsize=4); s.mount('https://',a); return s
def rpc(s,fn,body,tok=None,timeout=20):
    h={'apikey':K,'Content-Type':'application/json','Authorization':'Bearer '+(tok or K)}
    t=time.perf_counter(); r=s.post(f'{U}/rest/v1/rpc/{fn}',data=json.dumps(body),headers=h,timeout=timeout)
    return r.status_code,(time.perf_counter()-t)*1000,(r.json() if r.content else None)
