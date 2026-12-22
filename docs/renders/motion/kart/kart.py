"""Snap-mounted kart bodywork and rear wheels on the B/G/F steering module."""
from pathlib import Path
from math import cos,hypot,pi,sin,radians
import sys

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'steering'))
import build as steer
from models import Study,preview,connected,separate
sys.path.insert(0,str(HERE))
import seat,bumper,carrier

WORK=Path('display/build/kart')
OUT=steer.OUT=preview.model.OUT=preview.compose.OUT=preview.assemble.ART=WORK/'assets/models/parts'
OUT.mkdir(parents=True,exist_ok=True)
FAMILIES=[('seat','Driver seats',seat,'panel:blue'),
          ('bumper','Front bumpers',bumper,'blue'),
          ('carrier','Rear wheel mounts',carrier,'loose')]


def rear(b,axle):
    # The collars of the same rotating stub as at the front bear against
    # the two outer faces. Check each box in its swept circular envelope.
    parts=b.data['elements']
    assert separate(parts,axle) and connected(parts)
    root={'from':[-16.5,16,-16.5],'to':[-7.5,20,16.5]}
    assert separate(parts,[root]) and connected(parts+[root])
    for e in parts:
        x,y,z=e['from']
        X,Y,Z=e['to']
        assert X<13.5 and (x>=-6 or y>=20)
        gap=hypot(max(0,y-16,16-Y),max(0,z,-Z))
        for bit in axle:
            a,h,c=bit['from']
            A,H,C=bit['to']
            if X>a and x<A:
                assert gap>hypot(max(16-h,H-16),max(-c,C))


def body():
    # There are thirteen rows of stud centres from -36 to 108. The plate
    # is centred on z=36 in the assembly. The top of a stud sits at y=16.
    deck=Study('chassis')
    posts=steer.plain.tile(deck,7,13,False,-42,-78,'cloud')
    deck.finish()
    reserved=set()
    def check(b,x,z,angle):
        bits=b.data['elements']
        for e in bits:
            if e['from'][1]!=-1:continue
            cx=(e['from'][0]+e['to'][0])/2
            cz=(e['from'][2]+e['to'][2])/2
            # The two side walls centre the underside socket on a stud.
            if e['to'][2]-e['from'][2]!=5 or cx%12!=2:continue
            u,v=cx-2,cz
            if angle==90:u,v=v,-u
            if angle==180:u,v=-u,-v
            site=(x+u,z+v-36)
            assert site in posts and site not in reserved,site
            reserved.add(site)
    for x,z in [(0,0),(-36,0),(36,0),(-36,96),(36,96)]:
        check(Study('foot_0','orange'),x,z,90)
    check(Study('seat_0','panel:blue'),0,54,180)
    check(Study('bar_0','blue'),0,-36,180)
    assert len(reserved)==17,reserved
    print(len(reserved),'socket centres on 7 × 13 board')


def front():
    axle=steer.fixed_parts()
    for key,i,draw in [('handwheel',1,steer.handwheel.draw),('lever',6,steer.pitman),
                       ('knuckle',5,lambda b,i:steer.pivot(b,i,axle))]:
        b=steer.LooseDrive(f'{key}_{i}')
        draw(b,i)
        b.finish()
    configs=[steer.steering(radians(22)*sin(2*pi*i/40)) for i in range(40)]
    (WORK/'poses.tsv').write_text('\n'.join('\t'.join(map(str,c)) for c in configs))
    return axle


def tread_limit():
    # Road B's inner face is 13.5 px out from the pivot. Allow a 13 px
    # rolling radius for the corners of the octagon, at either front wheel.
    angles=[abs(radians(a)) for i in range(-220,221)
            for a in steer.steering(radians(i/10))[1::4]]
    return min(48+13.5*cos(a)-13*sin(a) for a in angles)


def build():
    axle=front()
    edge=tread_limit()
    print(f'441 steering poses, nearest tread at least {edge:.2f} px from centre')
    body()
    lines=[]
    for key,title,mod,base in FAMILIES:
        shapes=set()
        for v in range(8):
            b=Study(key+'_'+str(v),base)
            b.data['connectors']=[]
            mod.draw(b,v)
            b.finish()
            parts=b.data['elements']
            assert connected(parts),(key,v)
            if mod is carrier:rear(b,axle)
            if mod is seat:
                # The front linkage reaches at most 26 px aft of the column.
                assert 54-b.data['visual']['to'][2]>26
                assert 54-b.data['visual']['from'][2]<79.5
            if mod is bumper:
                assert max(-b.data['visual']['from'][0],b.data['visual']['to'][0])<edge
                assert -36-b.data['visual']['from'][2]<-26
                assert b.data['visual']['to'][2]>6
                small=Study('short_'+str(v),base)
                mod.draw(small,v,68)
                small.finish()
                assert connected(small.data['elements'])
            shapes.add(str(preview.geometry(b)))
        assert len(shapes)==len(set(mod.NAMES))==8
        print(title,len(shapes),'options')
        lines.append('\t'.join([key,title,*mod.NAMES]))
    preview.write_preview(WORK,lines)


if __name__=='__main__':build()
