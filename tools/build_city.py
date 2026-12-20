"""OpenStreetMap + terrain -> public/data/<city>.json. Usage: python3 tools/build_city.py baku
Unit: 1 = 10 m, x east, z south, the numbers in the file are x20. City bounds and special buildings: tools/cities.json"""
import glob, json, math, os, re, sys, zlib
import numpy as np
from PIL import Image
HERE=os.path.dirname(os.path.abspath(__file__)); CITY=sys.argv[1]; C=json.load(open(os.path.join(HERE,'cities.json')))[CITY]; OSM=os.path.join(HERE,'osm',CITY)
S,W,N,E=C['plate']
LAT0,LON0=(S+N)/2,(W+E)/2
KX=111.320*math.cos(math.radians(LAT0))*100; KZ=110.574*100   # degrees -> units
P=20
def xz(lon,lat): return ((lon-LON0)*KX, -(lat-LAT0)*KZ)
BX,BZ=xz(E,S)
load=lambda n: json.load(open(os.path.join(OSM,n)))['elements']
geo=lambda g:[xz(p['lon'],p['lat']) for p in g]
q=lambda pts:[int(round(v*P)) for p in pts for v in p]

# ---------- terrain
def dem(sub,z):
    f=[tuple(map(int,os.path.basename(p)[:-4].split('-'))) for p in glob.glob(f'{OSM}/{sub}/*.png')]; xs=sorted({a for a,_ in f}); ys=sorted({b for _,b in f})
    a=np.vstack([np.hstack([np.asarray(Image.open(f'{OSM}/{sub}/{x}-{y}.png').convert('RGB')).astype(float) for x in xs]) for y in ys]); n=2**z
    return a[...,0]*256+a[...,1]+a[...,2]/256-32768, lambda lon,lat:(((lon+180)/360*n-xs[0])*256, ((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n-ys[0])*256)
def blur(m,s):
    r=int(s*3); k=np.exp(-0.5*(np.arange(-r,r+1)/s)**2); k/=k.sum()
    m=np.pad(m,r,mode='edge'); m=np.apply_along_axis(lambda v:np.convolve(v,k,'valid'),0,m); return np.apply_along_axis(lambda v:np.convolve(v,k,'valid'),1,m)
def grid(m,tile,box,w,h):
    s,w0,n,e=box; out=[]
    for j in range(h):
        lat=n+(s-n)*j/(h-1)
        for i in range(w):
            px,py=tile(w0+(e-w0)*i/(w-1),lat); x0,y0=int(px),int(py); fx,fy=px-x0,py-y0
            out.append(round(float(m[y0,x0]*(1-fx)*(1-fy)+m[y0,x0+1]*fx*(1-fy)+m[y0+1,x0]*(1-fx)*fy+m[y0+1,x0+1]*fx*fy),1))
    return out
TW,TH=161,171; R=C.get('relief',{}); m,tile=dem('dem',14)
# base: the height counted as zero, k: vertical factor (so the terrain does not look inflated in a hilly city)
m=np.clip((m-R.get('base',-27))*R.get('k',1),0,R.get('max',260)); terr=grid(blur(m,R.get('blur',7)),tile,(S,W,N,E),TW,TH)
ridge=None
if 'ridge' in C: rm,rt=dem('ridge',11); ridge={'w':240,'h':110,'d':[int(v) for v in grid(rm,rt,C['ridge'],240,110)]}

# ---------- polygons
def join(segs):
    segs=[s for s in segs if len(s)>1]; ch=[]
    while segs:
        s=segs.pop(0); go=True
        while go and s[0]!=s[-1]:
            go=False
            for i,t in enumerate(segs):
                for u in(t,t[::-1]):
                    if u[0]==s[-1]: s=s+u[1:]; go=True
                    elif u[-1]==s[0]: s=u[:-1]+s; go=True
                    if go: break
                if go: segs.pop(i); break
        ch.append(s)
    return ch
area=lambda r:sum(r[i-1][0]*r[i][1]-r[i][0]*r[i-1][1] for i in range(len(r)))/2
def simplify(r,eps):
    if len(r)>1 and r[0]==r[-1]: r=r[:-1]
    out=list(r); ch_=True
    while ch_ and len(out)>4:
        ch_=False
        for i in range(len(out)):
            a_,b,c=out[i-1],out[i],out[(i+1)%len(out)]
            L=math.hypot(c[0]-a_[0],c[1]-a_[1]) or 1e-9
            if abs((c[0]-a_[0])*(a_[1]-b[1])-(a_[0]-b[0])*(c[1]-a_[1]))/L<eps: out.pop(i); ch_=True; break
    return out
def thin(r,step):  # thin out dense points
    o=[r[0]]
    for p in r[1:]:
        if math.hypot(p[0]-o[-1][0],p[1]-o[-1][1])>=step: o.append(p)
    return o
def inside(p,r):
    c=False; j=len(r)-1
    for i in range(len(r)):
        if (r[i][1]>p[1])!=(r[j][1]>p[1]) and p[0]<(r[j][0]-r[i][0])*(p[1]-r[i][1])/(r[j][1]-r[i][1])+r[i][0]: c=not c
        j=i
    return c
def cut(r,b):  # clip the polygon to a square (Sutherland-Hodgman)
    for ax,sg in((0,1),(0,-1),(1,1),(1,-1)):
        o=[]
        for i in range(len(r)):
            a_,c=r[i-1],r[i]; da,dc=b-sg*a_[ax],b-sg*c[ax]
            if (da>=0)!=(dc>=0): t=da/(da-dc); o.append((a_[0]+(c[0]-a_[0])*t,a_[1]+(c[1]-a_[1])*t))
            if dc>=0: o.append(c)
        r=o
        if len(r)<3: return []
    return r
def parts(e,role='outer'): return [geo(e['geometry'])] if e['type']=='way' and role=='outer' else join([geo(m['geometry']) for m in e.get('members',[]) if m.get('role')==role and m.get('geometry')]) if e['type']!='way' else []

# ---------- coast -> land polygon
wide=load('wide.json'); nature=load('nature.json'); BIG=3500
coast=[geo(e['geometry']) for e in wide if e['tags'].get('natural')=='coastline']
if coast:
    ch=[]; segs=coast
    while segs:
        s=segs.pop(0); go=True
        while go:
            go=False
            for i,t in enumerate(segs):
                if t[0]==s[-1]: s=s+t[1:]; segs.pop(i); go=True; break
                if t[-1]==s[0]: s=t[:-1]+s; segs.pop(i); go=True; break
        ch.append(s)
    main=max((c for c in ch if c[0]!=c[-1]),key=len)
    land=[main+[(BIG,main[-1][1]),(BIG,-BIG),(-BIG,-BIG),(-BIG,main[0][1])]]+[c for c in ch if c[0]==c[-1]]
else: land=[[(BIG,BIG),(BIG,-BIG),(-BIG,-BIG),(-BIG,BIG)]]
# rivers and lakes: o outer ring, i island
water=[]
if C.get('water'):
    for e in nature:
        if e['tags'].get('natural')!='water': continue
        for r in parts(e):
            r=cut(thin(r,0.5),1290)
            if len(r)>3 and abs(area(r))>C['water']: water.append({'o':q(r),'i':[q(h) for h in (cut(thin(g,0.5),1290) for g in parts(e,'inner')) if len(h)>3 and abs(area(h))>0.5]})

# ---------- buildings
def num(v):
    m=re.match(r'\s*([\d.]+)',v or ''); return float(m.group(1)) if m else 0
SP={int(k):v for k,v in C.get('special',{}).items()}; FL=C.get('flames',[]); H=C.get('heights',{}); MIN=C.get('min',0.35)
buildings=[]; flames=[None]*len(FL); special={}
# if building:part exists, its parts are used instead of the overall outline of the building: the height is accurate there
PARTS=[]; aerial=[]; has=set()
if os.path.exists(os.path.join(OSM,'parts.json')):
    for e in load('parts.json'):
        t=e['tags']
        if t.get('aerialway') and e['type']=='way': aerial.append(geo(e['geometry'])); continue
        h=num(t.get('height')) or num(t.get('building:levels'))*3.3
        if not h or not e.get('geometry'): continue
        r=simplify(geo(e['geometry']),0.1)
        if len(r)>2 and abs(area(r))>0.25: PARTS.append((h,r if area(r)>0 else r[::-1],sum(p[0] for p in r)/len(r),sum(p[1] for p in r)/len(r)))
for e in load('buildings.json'):
    rings=[e['geometry']] if e['type']=='way' else [m['geometry'] for m in e.get('members',[]) if m.get('role')=='outer' and m.get('geometry')]
    t=e['tags']; name=t.get('name','')
    for g in rings:
        r=simplify(geo(g),0.04 if CITY=='baku' else 0.1)
        if len(r)<3: continue
        ar=abs(area(r))
        if ar<MIN and e['id'] not in SP: continue
        if area(r)<0: r=r[::-1]
        if any(abs(x)>BX-1.2 or abs(z)>BZ-1.2 for x,z in r): continue
        if PARTS and e['id'] not in SP and str(e['id']) not in H:
            x0,x1,z0,z1=min(p[0] for p in r),max(p[0] for p in r),min(p[1] for p in r),max(p[1] for p in r); mine=[i for i,p in enumerate(PARTS) if x0<p[2]<x1 and z0<p[3]<z1 and inside((p[2],p[3]),r)]
            if mine and sum(abs(area(PARTS[i][1])) for i in mine)>ar*0.5: has.update(mine); continue
        h=H.get(str(e['id'])) or num(t.get('height')) or num(t.get('building:levels'))*3.3+(1 if num(t.get('building:levels')) else 0)
        if not h:
            k=zlib.crc32(str(e['id']).encode())%1000/1000
            h=3.6+3.3*int(k*(2.2 if ar<2.5 else 4.5 if ar<12 else 3.2))
        if e['id'] in FL: flames[FL.index(e['id'])]={'h':h,'ring':q(r)}; continue
        if e['id'] in SP: special[SP[e['id']]]={'h':h,'ring':q(r)}; continue
        if CITY=='baku' and ('Kristal' in name or 'Crystal' in name): special['crystal']={'h':h,'ring':q(r)}; continue
        buildings.append([round(h,1)]+q(r))

for i in has: buildings.append([round(PARTS[i][0],1)]+q(PARTS[i][1]))

# ---------- roads
def clip(pts,bx,bz):
    runs=[]; cur=[]
    for a_,b in zip(pts,pts[1:]):
        dx,dz=b[0]-a_[0],b[1]-a_[1]; t0,t1=0,1; ok=True
        for p_,q_ in((-dx,a_[0]+bx),(dx,bx-a_[0]),(-dz,a_[1]+bz),(dz,bz-a_[1])):
            if p_==0:
                if q_<0: ok=False
            else:
                r=q_/p_
                if p_<0: t0=max(t0,r)
                else: t1=min(t1,r)
        if not ok or t0>=t1:
            if len(cur)>1: runs.append(cur)
            cur=[]; continue
        A=(a_[0]+dx*t0,a_[1]+dz*t0); B=(a_[0]+dx*t1,a_[1]+dz*t1)
        if not cur or t0>0: 
            if len(cur)>1: runs.append(cur)
            cur=[A]
        cur.append(B)
        if t1<1: runs.append(cur); cur=[]
    if len(cur)>1: runs.append(cur)
    return runs
CLS={'motorway':4,'trunk':4,'primary':3,'secondary':2,'tertiary':1}
roads=[]
for e in load('roads.json'):
    hw=e['tags']['highway']; c=CLS.get(hw.replace('_link',''),0)
    if hw.endswith('_link'): c=min(c,1)
    if hw=='pedestrian': c=-1
    if e['tags'].get('tunnel') in('yes','building_passage'): continue
    for r in clip(geo(e['geometry']),BX-.6,BZ-.6): roads.append([c, 1 if e['tags'].get('oneway')=='yes' else 0]+q(r))
wroads=[]
for e in wide:
    hw=e['tags'].get('highway')
    if not hw: continue
    g=geo(e['geometry']); g=[p for i,p in enumerate(g) if i in(0,len(g)-1) or i%2==0]
    wroads.append([CLS[hw]]+[int(round(v*2)) for p in g for v in p])
parks=[]; piers=[]; woods=[]; rivers=[]
for e in nature:
    t=e['tags']
    if t.get('natural') in('coastline','water'): continue
    if t.get('waterway'): rivers+= [q(r) for r in clip(geo(e['geometry']),BX-.6,BZ-.6)]; continue
    if CITY=='baku': gs=[geo(g) for g in ([e['geometry']] if e['type']=='way' else [m['geometry'] for m in e.get('members',[]) if m.get('role')=='outer' and m.get('geometry')])]
    else: gs=[r for r in (thin(g,0.3) for g in parts(e)) if len(r)>3 and abs(area(r))>1.5 and any(abs(x)<BX and abs(z)<BZ for x,z in r)]
    for g in gs: (piers if t.get('man_made') else woods if CITY!='baku' and (t.get('natural')=='wood' or t.get('landuse')=='forest') else parks).append(q(g))
out={'bx':round(BX,2),'bz':round(BZ,2),'p':P,'terrain':{'w':TW,'h':TH,'d':terr},'land':[q(l) for l in land],'buildings':buildings,'flames':flames,'special':special,'roads':roads,'wideRoads':wroads,'parks':parks,'piers':piers}
if CITY!='baku': out.update(water=water,woods=woods,rivers=rivers)
if ridge: out['ridge']=ridge
if aerial: out['aerial']=[q(a) for a in aerial]
if C.get('boats'):  # river line the boats follow: the parts with a matching name are joined, the longest one inside the tile is kept
    L=lambda r:sum(math.hypot(b[0]-a[0],b[1]-a[1]) for a,b in zip(r,r[1:]))
    lines=join([geo(e['geometry']) for e in nature if e['tags'].get('waterway')=='river' and C['boats'] in json.dumps(e['tags'],ensure_ascii=False)])
    out['boats']=q(thin(max((r for l in lines for r in clip(l,BX-8,BZ-8)),key=L),1.5))
D=os.path.join(HERE,'..','public','data',CITY+'.json'); json.dump(out,open(D,'w'),separators=(',',':'))
print(CITY,'tile',out['bx'],out['bz'],'buildings',len(buildings),'special',list(special),'roads',len(roads),'wide',len(wroads),'parks',len(parks),'woods',len(woods),'water',len(water),'rivers',len(rivers),'terrain',min(terr),max(terr),os.path.getsize(D)//1024,'KB')
