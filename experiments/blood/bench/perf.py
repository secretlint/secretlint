# Run time (median) and peak memory of the builds, in turns. usage: perf.py OUT RUNS SET...
import subprocess,time,json,sys,os,resource,statistics as st
S={"one file":("/tmp/corpus/one","a.js"),"react":("/tmp/corpus/react","**/*"),"vscode":("/tmp/corpus/vscode","**/*"),"linux":("/tmp/corpus/linux","**/*")}
B={"Node.js":["node","/tmp/ref/packages/secretlint/bin/secretlint.js"],"Bun AOT":["/tmp/w/main/sl"],"Bun AOT, trimmed":["/tmp/st/v/r2"],"Blood":["/tmp/w/slb-ns"],"Blood + SIMD":["/tmp/w/slb-vs"]}
P=lambda n:'--secretlintrcJSON={"rules":[{"id":"@secretlint/secretlint-rule-preset-%s"}]}'%n
out,runs=sys.argv[1],int(sys.argv[2]);res={}
for s in sys.argv[3:]:
  s,cores=(s.split("@")+[""])[:2];cwd,pat=S[s]
  for pre in ["recommend","canary"]:
    t={b:[] for b in B};m={b:0 for b in B};names=list(B)
    for i in range(runs+1):
      for b in names[i%5:]+names[:i%5]:
        cmd=(["taskset","-c","0-%d"%(int(cores)-1)] if cores else [])+["/tmp/b/rss2"]+B[b]+["--format=json",P(pre),pat]
        r=subprocess.run(cmd,cwd=cwd,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE,text=True)
        ms,kb=map(float,r.stderr.strip().split("\n")[-1].split()[:2])
        if i: t[b].append(ms);m[b]=max(m[b],kb)
    k=f"{s}@{cores}" if cores else s
    res[f"{k}|{pre}"]={b:{"ms":round(st.median(t[b]),1),"min":min(t[b]),"max":max(t[b]),"mb":round(m[b]/1024,1)} for b in B}
    print(k,pre,{b:(res[f"{k}|{pre}"][b]["ms"],res[f"{k}|{pre}"][b]["mb"]) for b in B},flush=True)
old=json.load(open(out)) if os.path.exists(out) else {};old.update(res);json.dump(old,open(out,"w"),indent=1)
