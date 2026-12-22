"""Interchangeable slider-crank studies. All coordinates use model pixels."""
from pathlib import Path
from math import cos,sin,pi,hypot,sqrt
from itertools import product
from copy import deepcopy
import sys

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'transmission'))
from models import LooseDrive,Study,preview,connected,separate,offset,drive,support
from materials import ALLOY,IRON
sys.path.insert(0,str(HERE))
import crank,rod,slide

WORK=Path('display/build/linkage')
OUT=preview.model.OUT=preview.compose.OUT=preview.assemble.ART=WORK/'assets/models/parts'
OUT.mkdir(parents=True,exist_ok=True)
THROW=8
LENGTH=36


def pin(b,x,y):
    # The free pivot has the same square stock as shaft A. Its corners clear
    # all eight flats in the orange bushing, even when the link turns.
    assert hypot(2,2)<3
    b.box(x,y-2,6,4,4,6,ALLOY)
    b.box(x,y-3,9.5,6,6,1,IRON,south='655554 544443 544443 443332 443332 332221')
    b.box(x,y-2,10.5,4,4,1,ALLOY,south='6554 5113 4113 4332')


def merge(b,p):
    for k in ('elements','quads'):
        b.data[k]+=deepcopy(p.data[k])


def profile(b):
    ps=[pt for q in b.data['quads'] for pt in q['corners']]
    for e in b.data['elements']:
        ps.extend(product(*zip(e['from'],e['to'])))
    return ps


def arm(b,v):
    crank.draw(b,v)
    parts=b.data['elements']
    assert connected(parts)
    assert all(-3<=z<=3 and hypot(x,y-20)<14 for x,y,z in profile(b))
    shaft={'from':[-2,18,-21.5],'to':[2,22,2.5]}
    assert separate(parts,[shaft])
    assert sum(connected([p,shaft]) for p in parts)==4
    pin(b,THROW,20)
    assert connected(parts)


def beam(b,v,length):
    rod.draw(b,v,length)
    assert connected(b.data['elements'])
    assert all(-2<=z<=2 and abs(y-20)<7 for x,y,z in profile(b))
    for c in (0,length):
        # The entire 6 px opening is bounded by eight tangent planes.
        for q in b.data['quads']:
            assert any(all((x-c)*cos(a*pi/4)+(y-20)*sin(a*pi/4)>=3-1e-5
                           for x,y,z in q['corners']) for a in range(8))
        for e in b.data['elements']:
            assert e['from'][0]>=c+5 or e['to'][0]<=c-5


def guide(b,v):
    track=Study('track_'+str(v),'orange')
    track.data['connectors']=[]
    slide.frame(track,v)
    track.finish()
    car=Study('car_'+str(v))
    slide.carriage(car,v)
    assert all(z<=3 and abs(x)<=6 for x,y,z in profile(car))
    pin(car,0,16)
    car.finish()
    assert connected(car.data['elements'])
    fixed=track.data['elements']
    assert connected(fixed)
    assert all(z<=3 or y<=7 for x,y,z in profile(track))
    # Sweeping each solid over the full stroke also checks positions
    # between the animation frames. The end stops must stay clear.
    swept=deepcopy(car.data['elements'])
    for e in swept:
        e['from'][0]-=THROW
        e['to'][0]+=THROW
    assert separate(swept,fixed),v
    for x in (-THROW,0,THROW):
        placed=[preview.model.translated(e,x,0,0) for e in car.data['elements']]
        assert connected(fixed+placed)
    merge(b,track)
    merge(b,car)


def assembly():
    base=Study('bearing_C','orange')
    base.data['connectors']=[]
    support.draw(base,2)
    base.finish()
    assert all(e['to'][2]-12<-3 for e in base.data['elements'])
    stub=Study('bar')
    stub.box(0,18,-9.5,4,4,24,ALLOY,south='6554 5443 4332 3221')
    stub.finish()
    assert hypot(2,2)<3
    # Any combination shares the two axes and the same depth layers.
    # Radial limit at the crank is 14. The nearest guide wall is x=19.
    assert THROW+6/cos(pi/8)<16 and 14<LENGTH-17
    for i in range(721):
        a=i*pi/360
        px,py=THROW*cos(a),THROW*sin(a)
        x=px+sqrt(LENGTH**2-py**2)
        assert abs(x-LENGTH)<=THROW+1e-6
        assert abs(hypot(x-px,py)-LENGTH)<1e-6
    print('16 px stroke, 36 px link, 721 angles, independent joints')


def build():
    lines=[]
    for key,title,mod in [('crank','Crank arms',crank),('rod','Connecting rods',rod),
                          ('slide','Linear slides',slide)]:
        shapes=set()
        for v in range(8):
            b=LooseDrive(f'{key}_{v}')
            if mod is crank:arm(b,v)
            elif mod is rod:
                beam(b,v,LENGTH)
                for span in (24,48,60):beam(LooseDrive('test'),v,span)
            else:guide(b,v)
            b.finish()
            shapes.add(str(preview.geometry(b)))
        assert len(shapes)==len(set(mod.NAMES))==8
        print(title, '8 shapes')
        lines.append('\t'.join([key,title,*mod.NAMES]))
    assembly()
    preview.write_preview(WORK,lines)


if __name__=='__main__':build()
