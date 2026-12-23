"""Rebuild the current design library without the original exploratory renders."""
from pathlib import Path
from functools import lru_cache
from math import dist
import gzip,json,sys
import surface

HOME=Path(__file__).resolve().parent
BUILD=HOME.parents[2]/'display/build'
OUT=BUILD/'patina'
PACK=HOME/'models.json.gz'

def encode(data):
    return json.dumps(data,separators=(',',':')).encode()

def collect():
    import circuit_sources,motion_sources,optic_sources
    inputs={**circuit_sources.sources(),**motion_sources.sources(),**optic_sources.sources()}
    for row in (BUILD/'grounded/index.tsv').read_text().splitlines():
        n,k,_,x,y,z,*_=row.split('\t')
        if n=='fit':continue
        v={'8':1,'48':5}.get(n,0)
        inputs[n]=('grounded',f'{k}_{v}',(int(x),int(y),int(z)))
    models,unique,items={},{},{}
    @lru_cache(3)
    def atlas(d):return json.loads((BUILD/d/'sprites.json').read_bytes())
    def load(d,s):return json.loads((BUILD/d/'assets/models/parts'/(s+'.json')).read_bytes())
    def read(d,s,id):
        m=load(d,s)
        assert id not in models
        m['id']=id
        models[id]=m
        if id.startswith('view_belt'):
            size=int(s.split('_')[1])
            half=size//2+12
            for x in (-half,half):
                drum=load(d,'drum_'+str(size))
                for e in drum['elements']:
                    e['from'][0]+=x
                    e['to'][0]+=x
                    m['elements'].append(e)
                for q in drum['quads']:
                    for point in q['corners']:point[0]+=x
                    m['quads'].append(q)
            m['visual']={**m['visual'],'from':[-size-15,17-size//2,-5],'to':[size+15,23+size//2,5]}
        for target,key in surface.face_refs(m):
            rows=tuple(atlas(d)[target[key]])
            target[key]=unique.setdefault(rows,'a%d'%len(unique))
        for i,child in enumerate(m.get('movables',[])):
            name=id+'_'+str(i)
            read(d,child['part'],name)
            child['part']=name
    for k,(d,s,eye) in sorted(inputs.items(),key=lambda p:p[1][0]):
        read(d,s,'view_'+k)
        items[k]=[d,s,eye,optic_sources.poses(d,s,eye)]
    data=encode(dict(items=items,models=models,sprites={k:v for v,k in unique.items()}))
    PACK.write_bytes(gzip.compress(data,compresslevel=7,mtime=0))
    print(len(items),'views',len(models),'models',len(unique),'original sprites')

def export():
    raw=json.loads(gzip.decompress(PACK.read_bytes()))
    assets=OUT/'assets/models/parts'
    assets.mkdir(exist_ok=True,parents=True)
    unique,stats,views={},[],[]
    def register(rows):return unique.setdefault(rows,'finish_%05d'%len(unique))
    def finish(id,d):
        m=raw['models'][id]
        before=encode(m)
        refs=list(surface.face_refs(m))
        old=[t[f] for t,f in refs]
        if d=='grounded':
            for t,f in refs:t[f]=register(tuple(raw['sprites'][t[f]]))
            count=0
        else:count=surface.repaint(m,raw['sprites'],register)
        (assets/(id+'.json')).write_bytes(encode(m))
        for (t,f),name in zip(refs,old):t[f]=name
        assert before==encode(m)
        for c in m.get('movables',[]):count+=finish(c['part'],d)
        return count
    for key,(d,s,eye,poses) in raw['items'].items():
        name='view_'+key
        n=finish(name,d)
        m=raw['models'][name]
        b=m['visual']
        scale=min(22,max(1,int(660/dist(b['from'],b['to']))))
        if d=='fibre':scale=12 if key.startswith('fibre') else 19 if key.startswith('free') else 11
        if d=='grounded':scale={'42':3,'48':4}.get(key,scale)
        assert not poses or len(poses)==len(m['movables']),key
        views.append([key,scale,*eye,*[v for p in poses for v in p]])
        stats.append([key,d,s,n])
    sprites={k:v for v,k in unique.items()}
    (OUT/'sprites.json').write_bytes(encode(sprites))
    for filename,rows in [('views',views),('coverage',stats)]:
        (OUT/(filename+'.tsv')).write_text(''.join('\t'.join(map(str,r))+'\n' for r in rows))
    print(len(stats),'views',len(unique),'sprites',sum(r[3] for r in stats),'painted faces')
    print('Kept original surfaces:',*[k for k,d,s,n in stats if n==0 and d!='grounded'])

if __name__=='__main__':
    if '--collect' in sys.argv:collect()
    export()
