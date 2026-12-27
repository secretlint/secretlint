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
MB=lambda v:f"{v:,.0f} MB" if v>=20 else f"{v:.1f} MB"
def figure(rows,size,title,sub,note,**adjust):
    f,ax=plt.subplots(*rows,figsize=size,squeeze=False); f.subplots_adjust(**adjust); h=size[1]
    f.text(.012,1-.27/h,title,fontsize=19,fontweight="bold",va="top"); f.text(.012,1-.72/h,sub,fontsize=11.5,color="#666666",va="top")
    f.text(.012,.14/h,note,fontsize=10,color="#666666")
    return f,ax
VM="Linux VM, 4 vCPU, Xeon 2.1 GHz. secretlint ba2f51c (v15.4.0 + #1916), "
f,ax=figure((2,5),(19,8),"secretlint in Blood: command line","Same rules, same algorithm, same output, no SIMD. Canary preset (137 rules, 272 keywords). Shorter is better. Each panel has its own scale.",
    VM+"Node.js 22.24, Bun 1.5.0, Blood 0.0.23. Files in the page cache. Time is the median. Peak memory is the maximum resident set size.",left=.05,right=.985,top=.74,bottom=.075,wspace=.45,hspace=.62)
for a,(k,t,n) in zip(ax[0],SETS): panel(a,"Time: "+t,[(b,P[k+"|canary"][b]["ms"]) for b in B],ms,n+", 4 CPUs")
panel(ax[0][4],"Time: linux, 1 CPU",[(b,P["linux@1|canary"][b]["ms"]) for b in B],ms,"94,633 files, 1 CPU")
for a,(k,t,n) in zip(ax[1],SETS): panel(a,"Peak memory: "+t,[(b,P[k+"|canary"][b]["mb"]) for b in B],MB,n+", 4 CPUs")
panel(ax[1][4],"Size of the binary",[("Bun AOT",85064592/1e6),("Blood",int(sys.argv[2])/1e6)],MB,"Linux x64, not compressed")
f.savefig(D+"/cli.png",dpi=130,facecolor="white")
w=lambda x:[("JavaScript",x["js"]),("Blood (WASM)",x["blood"])]
f,ax=figure((1,4),(17,4),"secretlint in Blood: browser","Same rules, same algorithm, same output, no SIMD. Canary preset (137 rules, 272 keywords). Shorter is better. Each panel has its own scale.",
    VM+"Chromium 159, Blood 0.0.23. One thread and no file access. Time is the median.",left=.075,right=.985,top=.57,bottom=.13,wspace=.55)
ax=ax[0]
panel(ax[0],"Time: first result",w(W["cold"]["C"]),ms,"load and lint one source")
panel(ax[1],"Time: react",w(W["speed"]["react C"]),ms,"2,126 files, 17.6 M characters")
panel(ax[2],"Time: vscode",w(W["speed"]["vscode C"]),ms,"4,510 files, 63.1 M characters")
panel(ax[3],"Download size",[("JavaScript",50),("Blood (WASM)",351)],lambda v:f"{v} KB","gzip, all built-in rules")
f.savefig(D+"/browser.png",dpi=130,facecolor="white")
