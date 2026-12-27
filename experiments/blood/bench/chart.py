# Draws the charts from perf.json (command line) and browser.json (Chromium). usage: chart.py DIR
import json,sys
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
D=sys.argv[1]; P=json.load(open(D+"/perf.json")); W=json.load(open(D+"/browser.json"))
plt.rcParams.update({"font.family":"Inter","font.size":12,"text.color":"#191919","axes.edgecolor":"#d0d0d0","text.parse_math":False})
C={"Node.js":"#257de0","JavaScript":"#257de0","Bun AOT":"#f47230","Blood":"#00b894","Blood (WASM)":"#00b894"}
def panel(ax,title,rows,fmt,note=""):
    m=max(v for _,v in rows)
    for y,(n,v) in enumerate(rows):
        ax.barh(y,v,height=.62,color=C[n.split(" 1")[0]]); ax.text(v+m*.02,y,fmt(v),va="center",fontsize=12)
    ax.set_yticks(range(len(rows)),[n for n,_ in rows]); ax.invert_yaxis(); ax.set_xlim(0,m*1.24)
    ax.set_title(title,loc="left",fontsize=13.5,fontweight="semibold",pad=20 if note else 8)
    if note: ax.text(0,1.03,note,transform=ax.transAxes,fontsize=10.5,color="#666666")
    ax.tick_params(length=0); ax.set_xticks([]); [ax.spines[s].set_visible(False) for s in ("top","right","bottom")]
def ms(v): return f"{v:,.0f} ms" if v>=20 else f"{v:.1f} ms"
SETS=[("one file","1 file","startup"),("react","react","7,221 files"),("vscode","vscode","21,002 files"),("linux","linux","94,633 files")]
B=["Node.js","Bun AOT","Blood"]
def head(f,t,s): f.text(.012,.965,t,fontsize=19,fontweight="bold",va="top"); f.text(.012,.905 if f.get_figheight()>5 else .875,s,fontsize=11.5,color="#666666",va="top")
def foot(f,t): f.text(.012,.018,t,fontsize=10,color="#666666")
f,ax=plt.subplots(2,4,figsize=(17,7.6)); f.subplots_adjust(left=.055,right=.985,top=.77,bottom=.09,wspace=.38,hspace=.62)
head(f,"secretlint in Blood: run time","Same rules, same algorithm, same output. Recommended preset. Median, shorter is better. Each panel has its own scale.")
for a,(k,t,n) in zip(ax[0],SETS): panel(a,t,[(b,P[k+"|recommend"][b]["ms"]) for b in B],ms,n+", 4 CPUs")
panel(ax[1][0],"linux",[(b,P["linux@1|recommend"][b]["ms"]) for b in B],ms,"94,633 files, 1 CPU")
w=lambda x:[("JavaScript",x["js"]),("Blood (WASM)",x["blood"])]
panel(ax[1][1],"Browser: first result",w(W["cold"]["R"]),ms,"load and lint one source")
panel(ax[1][2],"Browser: react",w(W["speed"]["react R"]),ms,"2,126 files, 17.6 M characters")
panel(ax[1][3],"Browser: vscode",w(W["speed"]["vscode R"]),ms,"4,510 files, 63.1 M characters")
foot(f,"Linux VM, 4 vCPU, Xeon 2.1 GHz. secretlint ba2f51c (v15.4.0 + #1916), Node.js 22.24, Bun 1.5.0, Blood 0.0.23, Chromium 159. Files in the page cache. The browser has one thread and no file access.")
f.savefig(D+"/time.png",dpi=130,facecolor="white")
f,ax=plt.subplots(1,5,figsize=(17,4.4),width_ratios=[1,1,1,1,1.05]); f.subplots_adjust(left=.055,right=.985,top=.62,bottom=.13,wspace=.42)
head(f,"secretlint in Blood: peak memory and size","Recommended preset, 4 CPUs. Smaller is better. Each panel has its own scale.")
mb=lambda v:f"{v:,.0f} MB" if v>=20 else f"{v:.1f} MB"
for a,(k,t,n) in zip(ax,SETS): panel(a,"Memory: "+t,[(b,P[k+"|recommend"][b]["mb"]) for b in B],mb,n if n!="startup" else "1 file")
panel(ax[4],"Size of the binary",[("Bun AOT",85064592/1e6),("Blood",int(sys.argv[2])/1e6)],mb,"Linux x64, not compressed")
foot(f,"Peak memory is the maximum resident set size. In the browser (gzip): JavaScript 40 KB (all built-in rules 50 KB), Blood WASM 324 KB (all built-in rules).")
f.savefig(D+"/memory.png",dpi=130,facecolor="white")
