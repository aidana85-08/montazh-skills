# subs2.json -> одно слово на субтитр
import json,re,sys
d=json.load(open(sys.argv[1]));W=[]
for s in d['subs']:
    for k,(w,t) in enumerate(s['words']): W.append([w,t,s['end'],k==s['key']])
out=[]
for i,(w,t,e,key) in enumerate(W):
    nxt=W[i+1][1] if i+1<len(W) else e
    end=min(e,nxt) if i+1<len(W) and W[i+1][1]<e else e
    out.append({"words":[[w,t]],"end":round(max(end,t+0.12),2),"key":0 if key else -1})
json.dump({"duration":d['duration'],"subs":out},open(sys.argv[2],'w'),ensure_ascii=False,indent=0)
print(len(out))
