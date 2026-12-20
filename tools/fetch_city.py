"""Downloads the city map from OpenStreetMap (ODbL) and the terrain from open Terrarium tiles.
Usage: python3 tools/fetch_city.py baku    Result: tools/osm/<city>/"""
import json, math, os, subprocess, sys, time
HERE=os.path.dirname(os.path.abspath(__file__)); city=sys.argv[1]; C=json.load(open(os.path.join(HERE,'cities.json')))[city]
D=os.path.join(HERE,'osm',city); os.makedirs(os.path.join(D,'dem'),exist_ok=True)
EP=['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter','https://overpass.kumi.systems/api/interpreter']
B=','.join(map(str,C['fetch'])); W=','.join(map(str,C['wide']))
def get(name,query):
    out=os.path.join(D,name)
    if os.path.exists(out): return print(name,'exists',flush=True)
    for k in range(1,9):
        for e in EP:
            subprocess.run(['curl','-s','-A','osm-city-model/1.0','--max-time','170',e,'--data-urlencode','data='+query,'-o',out+'.tmp'])
            try: j=json.load(open(out+'.tmp'))
            except Exception: continue
            if 'remark' in j or not j.get('elements'): continue
            os.rename(out+'.tmp',out); return print(name,'ok',len(j['elements']),e,flush=True)
        print(name,'retry',k,flush=True); time.sleep(k*6)
    sys.exit(name+' not fetched')
get('buildings.json',f'[out:json][timeout:160];(way["building"]({B});relation["building"]({B}););out tags geom;')
get('parts.json',f'[out:json][timeout:160];(way["building:part"]({B});way["aerialway"]({B}););out tags geom;')
get('roads.json',f'[out:json][timeout:120];way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|pedestrian)(_link)?$"]({B});out tags geom;')
get('nature.json',f'[out:json][timeout:150];(way["natural"="coastline"]({W});way["leisure"~"^(park|garden|pitch|stadium)$"]({B});relation["leisure"~"^(park|garden)$"]({B});way["landuse"~"^(forest|grass)$"]({B});way["natural"~"^(wood|water)$"]({B});relation["natural"="water"]({B});way["waterway"="river"]({B});way["man_made"~"^(pier|breakwater|groyne)$"]({B}););out tags geom;')
get('marks.json',f'[out:json][timeout:120];(nwr["tourism"~"^(attraction|artwork|museum|hotel|viewpoint)$"]["name"]({B});nwr["historic"]["name"]({B});nwr["man_made"~"^(tower|mast|communications_tower)$"]({B});nwr["amenity"~"^(theatre|arts_centre|place_of_worship|university|marketplace)$"]["name"]({B});nwr["leisure"~"^(stadium|sports_centre)$"]["name"]({B});nwr["railway"="station"]({B}););out tags center;')
get('wide.json',f'[out:json][timeout:150];(way["highway"~"^(motorway|trunk|primary|secondary|tertiary)$"]({W});way["natural"="coastline"]({W}););out tags geom;')
def tiles(box,z):
    s,w,n,e=box; k=2**z; X=lambda lo:(lo+180)/360*k; Y=lambda la:(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*k
    return int(X(w)),int(X(e)),int(Y(n)),int(Y(s))
for z,box,sub in [(14,C['fetch'],'dem')]+([(11,C['ridge'],'ridge')] if 'ridge' in C else []):
    os.makedirs(os.path.join(D,sub),exist_ok=True); x0,x1,y0,y1=tiles(box,z); n=0
    for x in range(x0,x1+1):
        for y in range(y0,y1+1):
            f=os.path.join(D,sub,f'{x}-{y}.png'); n+=1
            if not os.path.exists(f): subprocess.run(['curl','-sf','--max-time','60','-o',f,f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],check=True)
    print(sub,n,'tiles',flush=True)
