"""Kinematic and clearance checks for the bogie study, including transitions."""
from pathlib import Path
from math import cos,sqrt,pi
from itertools import combinations
import json,sys
import numpy as np
from PIL import Image
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'loop'))
from route import path,STRAIGHT
OUT=Path('display/build/bogies')
ASSETS=OUT/'assets'
R=672/pi
COUNT=24576
META=json.loads((OUT/'registry.json').read_text())
files=set()

def check_model(key,m):
    p=Path('models/parts',key+'.json')
    files.add(p)
    model=json.loads((ASSETS/p).read_text())
    assert model['id']==key
    es=model['elements']
    def texture(name,w,h):
        filename=Path('textures/parts',name+'.png')
        if filename not in files:assert (ASSETS/filename).is_file()
        files.add(filename)
        if name not in sprites:
            with Image.open(ASSETS/filename) as im:sprites[name]=im.size
        assert sprites[name]==(w,h),(name,sprites[name],w,h)
    for e in es:
        for f,name in e['faces'].items():
            i,j=(0,2) if f in ('up','down') else (2,1) if f in ('east','west') else (0,1)
            texture(name,e['to'][i]-e['from'][i],e['to'][j]-e['from'][j])
    for q in model['quads']:texture(q['sprite'],q['w'],q['h'])
    for a,b in combinations(es,2):
        assert any(u>=v or w>=x for u,v,w,x in zip(a['from'],b['to'],b['from'],a['to'])),(key,a['from'],b['from'])
    if not m:return
    for field in ('elements','quads'):
        indices=[j for g in m['groups'] for j in range(*g[field])]
        assert indices==list(range(len(model[field])))
    assert sum(g['axis']=='Z' for g in m['groups'])==m['wheels']
    assert len(m['contacts'])==len(model['connectors'])==(2 if m['motorCount'] else 0)
    for i,contact in enumerate(m['contacts']):
        assert contact['terminal']==i and contact['socket']==model['connectors'][i]['at']
        x,y,z=contact['stud']
        assert sum(e['from']==[x-1.5,y,z-1.5] and e['to']==[x+1.5,y+1,z+1.5] for e in es)==1
        # Entire width of a 9 px strap at the stud, outside the three-row board.
        assert z+4.5 < -18 and not any(e['to'][1]>y+1 for e in es)
    for x,y,z in m['boardSockets']:
        assert not any(all(l<c+t and h>c-t for l,h,c,t in zip(e['from'],e['to'],[x,y-.5,z],[1.5,.5,1.5])) for e in es)
    assert 14.125>14 and sqrt(32)<6 # rotating collar below bridge
    assert 3.75<3.825*cos(pi/24) # rotating sleeve inside liner
    return model

def tangent(t):
    half=STRAIGHT+pi*R
    return np.where(t%(2*half)<half,1.,-1.)*np.exp(1j*np.maximum(0,t%half-STRAIGHT)/R)

def solve(s,xs):
    # End pins stay on the rail centreline. A three-pair frame is a chord,
    # so only the mid pin needs to travel laterally to meet the arc.
    d=xs[-1]
    if not d:return path(s,R),tangent(s),[(s,s*0)]
    h=d
    for _ in range(10):
        p,q=path(s-h,R),path(s+h,R)
        h=h*2*d/abs(q-p)
    u=(q-p)/(2*d)
    center=(p+q)/2
    assert max(abs(abs(u)-1))<1e-8
    axles=[(s-h,s*0)]
    if len(xs)==3:
        t=s.copy()
        for _ in range(5):t-=((path(t,R)-center)*u.conj()).real
        axles.append((t,((path(t,R)-center)*u.conj()).imag))
    axles.append((s+h,s*0))
    return center,u,axles

def check_fit(m):
    s=np.linspace(0,2*(STRAIGHT+pi*R),COUNT+1)
    xs=m['axlesX']
    r=m['treadRadius']
    tip=(r+2)/cos(pi/8)
    c,u,axes=solve(s,xs)
    yaw=slide=0
    extents=[]
    seam=(R+21)*(1-cos(3/R))
    for x,(t,dz) in zip(xs,axes):
        v=tangent(t)
        assert max(abs(c+u*(x+1j*dz)-path(t,R)))<1e-6
        a=np.abs(np.angle(v/u))
        # The centre saddle extends 9 pixels from the beam. Include both
        # yaw and transverse displacement at the tangent transitions.
        sideGap=15*np.cos(a)-tip*np.sin(a)-abs(dz)
        assert sideGap.min()>(9 if len(xs)==3 and x==0 else 4)
        yaw=max(yaw,np.max(a))
        slide=max(slide,np.max(abs(dz)))
        # Projection along the spine, using a bound for each separate profile.
        half=np.maximum.reduce([np.cos(a)*rr+np.sin(a)*w for rr,w in
            [(tip,17),(r/cos(pi/8),22),(sqrt(52),25),(5,14)]])
        # Motors extend in +X only, so compare the leading edge to the
        # following pair's trailing edge, never to a second motor nose.
        front=np.maximum(half,15*np.cos(a)+6*np.sin(a)) if m['motorCount'] else half
        extents.append((half,front))
        # Check inner face of the flange at the height of the railhead.
        reach=sqrt(tip**2-r**2)
        for sign in (-1,1):
            for offset in (-reach,0,reach):
                p=path(t,R)+v*(offset+17j*sign)
                shift=R-abs(p-np.clip(p.real,-STRAIGHT/2,STRAIGHT/2))
                assert min(18-sign*shift)>seam
    assert yaw<np.deg2rad(12) and slide<5
    # The saddle wings end at |Z|=9, the center pair can shift up to 5.
    assert m['deckY']-2-20>tip
    assert 14+r-tip>9 # retaining clips
    gap=min((np.min(xs[i+1]-xs[i]-a[1]-b[0]) for i,(a,b) in enumerate(zip(extents,extents[1:]))),default=None)
    if gap is not None:assert gap>0,gap
    return dict(yaw=round(float(np.degrees(yaw)),4),slide=round(float(slide),4),
                pairGap=None if gap is None else round(float(gap),4),
                deckGap=round(float(m['deckY']-20-tip),4))

def pack():
    assert len(META)==18
    results={}
    for key,m in META.items():
        check_model(key,m)
        results[key]=check_fit(m)
        if m['motorCount']:print(key,results[key])
    production=files.copy()
    check_model('fitted',None)
    files.intersection_update(production)
    info=dict(trackRadius=R,samples=COUNT,results=results)
    (OUT/'tests.json').write_text(json.dumps(info,indent=2))
    dst=HERE/'Bogie-kit.zip'
    with ZipFile(dst,'w') as z:
        def add(p,member):z.writestr(ZipInfo(str(member)),p.read_bytes(),compress_type=ZIP_DEFLATED)
        for f in sorted(files):add(ASSETS/f,f)
        for name in ('registry.json','tests.json'):add(OUT/name,name)
        for name in ('README.md','family.py','verify.py'):add(HERE/name,name)
    with ZipFile(dst) as z:
        assert not z.testzip()
        assert json.loads(z.read('registry.json'))==META
        for f in files:assert z.read(str(f))==(ASSETS/f).read_bytes()
    print(len(files),'checked resources')

sprites={}
if __name__=='__main__':pack()
