# Peak memory with a new copy of each binary for each run: the state of the page cache of the binary changes it by up to 10 MB. usage: mem.py perf.json
import json,sys,os,shutil,subprocess,statistics as st
P=json.load(open(sys.argv[1]))
S={"one file":("one","a.js"),"react":("react","**/*"),"vscode":("vscode","**/*"),"linux":("linux","**/*"),"linux@1":("linux","**/*")}
B={"Node.js":None,"Bun AOT":"/tmp/w/main/sl","Bun AOT, trimmed":"/tmp/st/v/r2","Blood":"/tmp/w/slb-ns"}
R='--secretlintrcJSON={"rules":[{"id":"@secretlint/secretlint-rule-preset-canary"}]}'
for k,(d,g) in S.items():
  m={b:[] for b in B}
  for i in range(5):
    for b,p in B.items():
      c="/tmp/st/copy"
      if p: shutil.copy(p,c); os.sync()
      r=subprocess.run((["taskset","-c","0"] if "@" in k else [])+["/tmp/b/rss2"]+([c] if p else ["node","/tmp/ref/packages/secretlint/bin/secretlint.js"])+["--format=json",R,g],cwd="/tmp/corpus/"+d,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE,text=True)
      m[b].append(float(r.stderr.split()[-1])/1024); p and os.remove(c)
  for b in B: P[k+"|canary"][b]["mb"]=round(st.median(m[b]),1)
  print(k,{b:[round(x,1) for x in sorted(v)] for b,v in m.items()},flush=True)
json.dump(P,open(sys.argv[1],"w"),indent=1)
