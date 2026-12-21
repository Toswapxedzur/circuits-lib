"""Rebuild fibre art and animated examples without changing the production parts."""
from pathlib import Path
from math import pi,sin,cos,radians,degrees,dist,sqrt
import sys,json
from functools import lru_cache
import links,ports,clear

CLEAR='--clear' in sys.argv
ART=clear if CLEAR else ports

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'magnetics'))
import generate as preview
WORK=Path('display/build/fibre')
OUT=WORK/'assets/models/parts'
OUT.mkdir(parents=True,exist_ok=True)
preview.model.OUT=preview.compose.OUT=preview.assemble.ART=OUT
Study=preview.Study
atlas=preview.assemble.SPRITES
poses=[]
FRAMES=48
WIDTHS=(1,2,3,4)
SIZES=(6,8,10,12,16,20,24)


@lru_cache(None)
def source(group):
    return json.loads((Path('display/build')/group/'sprites.json').read_text())


def borrow(group,name,key):
    folder=Path('display/build')/group/'assets/models/parts'
    m=json.loads((folder/(name+'.json')).read_text())
    assert not m.get('quads')
    for e in m['elements']:
        for face,token in e['faces'].items():
            rows=tuple(source(group)[token])
            e['faces'][face]=atlas.setdefault(rows,'study_%04d'%len(atlas))
    # Preserve the source geometry, including the clear LED shell.
    (OUT/(key+'.json')).write_text(json.dumps(dict(id=key,elements=m['elements'])))


def check_glass(b):
    if not CLEAR: return
    sprites={name:rows for rows,name in atlas.items()}
    def neutral(name):
        for row in sprites[name]:
            for i in range(0,len(row),8):
                r,g,b,a=bytes.fromhex(row[i:i+8])
                assert r==g==b and 0<a<255,(name,row)
    for e in b.data['elements']:
        assert e['translucent']
        for name in e['faces'].values(): neutral(name)
    for q in b.data['quads']: neutral(q['sprite'])


def assets():
    for src,name in [('lit_A_led','led'),('lit_B_lamp','lamp')]:
        borrow('selection',src,name)
    for src,name in [('reference_laser','laser'),('chosen_spotlight','spot'),('chosen_photodiode','eye')]:
        borrow('6688/picks',src,name)
    borrow('square','lens_convex_7_12','board')
    borrow('square','lensFrame_12','stand')
    borrow('square','convex_7_12','tube')
    for w in WIDTHS:
        for v in range(len(ART.NAMES)):
            b=Study(f'plug{v}_{w}')
            ART.plug(b,v,w)
            check_glass(b)
            b.finish()
            assert b.data['visual']['from'][2]==0 and b.data['visual']['to'][2]==8
            tip=b.data['elements'][-1]
            assert tip['from']==[-2.5,9.5,6] and tip['to']==[2.5,14.5,8]
    for kind in ('laser','led','lamp','spot','eye','free','tube'):
        for w in SIZES if kind=='tube' else (12,):
            b=Study(f'cap_{kind}{w}')
            ART.adapter(b,kind,w)
            check_glass(b)
            b.finish()
            for e in b.data['elements']:
                x,y,z=e['from']
                u,v,t=e['to']
                assert t<=6
                if t>4:
                    assert x>=2.5 or u<=-2.5 or y>=22.5 or v<=17.5


def part(b,name,x,y,z,yaw=0,pitch=0,centre=0):
    b.data['movables'].append(dict(part=name,at=[0,0,0],bindingType='rotate',axis=[0,1,0],
                                    channel='spin',pivot=[0,0,0],degPerUnit=1))
    poses.append('\t'.join(map(str,(b.data['id'],x,y,z,yaw,pitch,centre))))


def save(b):
    # Static quads form the cable, while the plug, adapter and source keep
    # their own local axes. Preview bounds include the assembled parts.
    for k in ('visual','collision'):
        b.data[k].update({'from':[-90,-5,-90],'to':[90,75,90]})
    check_glass(b)
    b.write()


# Four jacket studies, each shown on the identical centreline.
COLOURS=[
    ('DAFBFF','77CADD','4389AB','99DCE7','439FBF'),
    ('77DDEF','2699B5','186387','35B7CD','113F5B'),
    ('F4FFFF','A8CBDD','7090A8','C3E4ED','80AEC1'),
    ('63738A','394E66','1C2A40','506581','88DEF3')]


def cable(b,pts,w,v=0):
    rings,turn=links.sections(pts,w)
    strand=CLEAR and v==3 and w>1
    if strand:
        core,_=links.sections(pts,1)
        for a,c in zip(core,core[1:]):
            for j in range(4):
                k=(j+1)%4
                sprite=preview.assemble.sprite([['FFFFFF58' if j==0 else 'FFFFFF23']],'quad')
                b.quad([a[j],a[k],c[k],c[j]],sprite)
    for i,(a,c) in enumerate(zip(rings,rings[1:])):
        for j in range(4):
            k=(j+1)%4
            if CLEAR:
                tex=clear.surface(v,j,w,i)
                b.quad([a[j],a[k],c[k],c[j]],preview.assemble.sprite(tex,'quad'))
                continue
            tone=COLOURS[v]
            rows=[[tone[j]+'FF']*4 for _ in range(w)]
            if j==0 and w>=2:
                rows[-1]=[tone[1]+'FF']*4
            if j==1 and w>=3:
                rows[0]=[tone[3]+'FF']*4
            for row in rows: row[-1]=tone[4]+'FF'
            # U crosses the jacket, V runs along the link. The seam occupies
            # the last of four longitudinal pixels at every jacket width.
            texture=list(zip(*rows))
            b.quad([a[j],a[k],c[k],c[j]],preview.assemble.sprite(texture,'quad'))
    assert len(b.data['quads'])==(8 if strand else 4)*(len(pts)-1)
    return turn


def samples():
    for v in range(len(ART.NAMES)):
        b=Study(f'end{v}')
        cable(b,[(0,12,-8),(0,12,-4),(0,12,0)],3,v)
        part(b,f'plug{v}_3',0,12,0,centre=12)
        save(b)
        for w in WIDTHS:
            pts=links.sweep()
            b=Study(f'lead{v}_{w}')
            cable(b,pts,w,v)
            for angle,p in [(-90,pts[0]),(90,pts[-1])]:
                part(b,f'plug{v}_{w}',*p,angle,centre=12)
            save(b)


def terminal():
    # The same fibre end works without a device collar. Its output face
    # points along +Z, with a removable lens in front of the polished tip.
    for gap in (0,6):
        b=Study(f'free{gap}')
        cable(b,[(0,12,-12),(0,12,-8),(0,12,-4),(0,12,0)],3)
        part(b,'plug0_3',0,12,0,centre=12)
        part(b,'cap_free12',0,12,12+gap,180,centre=20)
        save(b)


def check_seat(key,y,z,up):
    def load(name):
        return json.loads((OUT/(name+'.json')).read_text())['elements']
    def mount(p):
        x,h,t=p
        return (x,y+t,z+20-h) if up else (x,y+h-20,z+t)
    device=load(key)
    for e in load('cap_'+key+'12'):
        corners=zip(mount(e['from']),mount(e['to']))
        low,high=zip(*(sorted(pair) for pair in corners))
        for m in device:
            assert any(min(b,d)<=max(a,c) for a,b,c,d in zip(low,high,m['from'],m['to'])),key


def devices():
    # Local y and z of the mating face. Device normal is +Y or +Z.
    for key,y,z,up in [('led',13,0,True),('laser',11.5,4.5,False),('spot',15.5,9.5,False),
                       ('lamp',11,0,True),('eye',13,0,True),('tube',17.5,9,False)]:
        check_seat(key,y,z,up)
        for gap in (0,5):
            b=Study(f'fit{gap}_{key}')
            if key=='tube':
                # Rear of the sleeve points towards the camera.
                part(b,'board',0,0,0)
                part(b,'stand',0,0,0)
                part(b,key,0,0,0,180)
            else:
                part(b,key,0,0,0)
            def shift(d): return (0,y+d,z) if up else (0,y,z+d)
            part(b,'cap_'+key+'12',*shift(gap),pitch=-90 if up else 0,centre=20)
            end=12+2*gap
            part(b,'plug0_2',*shift(end),yaw=0 if up else 180,pitch=90 if up else 0,centre=12)
            cable(b,[shift(end+j*4) for j in range(3)],2)
            save(b)


def demo():
    angles=[]
    for k in range(FRAMES):
        a=radians(20)*sin(2*pi*k/FRAMES)
        b=Study(f'live_{k}')
        pts=links.live(a)
        angles.append(cable(b,pts,3))
        part(b,'laser',-18,0,-42)
        part(b,'cap_laser12',-18,11.5,-37.5,centre=20)
        part(b,'plug0_3',*pts[0],180,centre=12)
        part(b,'board',18,0,42)
        for name in ('stand','tube'):
            part(b,name,18,0,42,degrees(a))
        part(b,'cap_tube12',18-9*sin(a),17.5,42-9*cos(a),180+degrees(a),centre=20)
        part(b,'plug0_3',*pts[-1],degrees(a),centre=12)
        assert dist(pts[-1],(18-21*sin(a),17.5,42-21*cos(a)))<1e-6
        assert dist(links.plus(pts[0],(0,0,4)),pts[1])<1e-6
        assert dist(links.plus(pts[-2],(4*sin(a),0,4*cos(a))),pts[-1])<1e-6
        assert abs(sum(dist(p,q) for p,q in zip(pts,pts[1:]))-80)<1e-6
        for w in WIDTHS:
            rings,_=links.sections(pts,w)
            assert min(y for ring in rings for x,y,z in ring)>5
            assert all(dist(p,q)>w*sqrt(2) for i,p in enumerate(pts) for q in pts[i+2:])
        save(b)
    print('20 links × 4 px. Peak bend',max(angles))


if __name__=='__main__':
    if CLEAR:
        (WORK/'names.txt').write_text('\n'.join(ART.NAMES))
    assets()
    samples()
    terminal()
    devices()
    demo()
    preview.write_preview(WORK,poses)
