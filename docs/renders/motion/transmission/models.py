"""Render-only models of the interchangeable square drives and their belt path."""
from pathlib import Path
from itertools import product
from math import pi,cos,sin,hypot
import sys

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent))
from studies import Study,preview,connected,separate,offset
sys.path[:0]=[str(HERE),str(HERE.parent/'octagon')]
import gear,pulley,belt,drive,support,rims
WORK=Path('display/build/transmission')
OUT=preview.model.OUT=preview.compose.OUT=preview.assemble.ART=WORK/'assets/models/parts'
OUT.mkdir(parents=True,exist_ok=True)
FAMILIES={'gear':('Gears',gear),'pulley':('Pulleys',pulley),'belt':('Belts',belt)}


def mesh(left_size=1,right_size=1):
    u,v=left_size,right_size
    spacing=12*(u+v)
    # The root octagon misses every opposing tip even at maximum extension.
    for first,other in ((u,v),(v,u)):
        assert gear.root(first)/cos(pi/8)+hypot(other*12+1,2)<spacing
    # Project each potential tooth pair on both sets of local axes.
    # Between samples both tips together travel less than 0.03 px.
    def rect(x,a,size):
        u,v=cos(a),sin(a)
        inside,outside=gear.root(size),size*12+1
        mid=(inside+outside)/2
        return (x+mid*u,mid*v),((u,v),(-v,u)),(outside-inside)/2
    def gap(a,b):
        (x,y),p,r=a
        (s,t),q,h=b
        def extent(axes,u,v,l):
            return sum(r*abs(u*i+v*j) for r,(i,j) in zip((l,2),axes))
        return max(abs(u*(x-s)+v*(y-t))-extent(p,u,v,r)-extent(q,u,v,h) for u,v in p+q)
    minimum=24
    for step in range(361):
        a=step*pi/1440
        left=[rect(0,(a+i*pi/4)/u,u) for i in range(8*u)]
        right=[rect(spacing,(pi/8-a+i*pi/4)/v,v) for i in range(8*v)]
        for f in left:
            for g in right:
                if g[0][0]-f[0][0]<9: minimum=min(minimum,gap(f,g))
    assert minimum>.03
    print(u*8,v*8,'minimum sampled tooth clearance',round(minimum,3))


class LooseDrive(Study):
    # The shared part painter starts at board height 4. Paint loose components
    # above that plane, then return the boxes to their local axle before fitting.
    def box(self,x,y,z,*args,**kwargs):
        super().box(x,y+32,z,*args,**kwargs)
        for corner in ('from','to'):
            self.data['elements'][-1][corner][1]-=32


def draw(key,module,size=1):
    radius=10+6*(size-1)
    pitch=24+12*size
    shapes=set()
    shaft=Study('axle')
    drive.draw(shaft,0)
    bar=offset(shaft.data['elements'],4)
    for v in range(8):
        b=LooseDrive(f'{key}_{v}'+('' if size==1 else f'_s{size}'))
        if key=='gear':module.draw(b,v,size)
        elif key=='pulley':module.draw(b,v,radius)
        else:module.draw(b,v,radius=radius,pitch=pitch)
        b.finish()
        elements=b.data['elements']
        faces=b.data['quads']
        geometry=(sorted((e['from'],e['to']) for e in elements),[q['corners'] for q in faces])
        shapes.add(str(geometry))
        if key!='belt':
            assert connected(elements) and separate(elements,bar), (key,v,size)
            assert sum(connected([e,*bar]) for e in elements)==4
            assert all(max(abs(x),abs(y-20))>=4 for q in faces for x,y,z in q['corners'])
        if key=='pulley':
            lane=pulley.PROFILES[v][0]
            assert lane>=5
            corners=[p for e in elements for p in product(*zip(e['from'],e['to']))]
            corners.extend(p for q in faces for p in q['corners'] if abs(p[2])<lane/2)
            for x,y,z in corners:
                extent=max(abs(x),abs(y-20),(abs(x)+abs(y-20))/2**.5)
                assert extent<=radius+.00001,(v,radius,x,y,z,extent)
        if key=='belt':
            assert all(abs(z)<=2.5 for q in faces for x,y,z in q['corners'])
    assert len(shapes)==8
    print(key,size,len(shapes),'distinct shapes')


def assembly(key,module,pair,distance):
    # Place two actual bearings C on the board grid. The fore-aft stagger
    # keeps their three-stud strips separate under the two-stud gear pair.
    mount=Study('foot_C','orange')
    support.draw(mount,2)
    mount.finish()
    base=Study(key+'_stand')
    for side,v in enumerate(pair):
        x=(side-.5)*distance
        z=-24 if side==0 and key=='gear' else -12
        parts=[preview.model.translated(e,x,4,z) for e in mount.data['elements']]
        assert separate(base.data['elements'],parts)
        base.data['elements']+=parts
        shaft=Study('plain_A')
        drive.draw(shaft,0)
        rotor=Study(key+'_drive'+str(side))
        module.draw(rotor,v)
        rotor.data['elements']+=offset(shaft.data['elements'],4,-20)
        rotor.finish()
        assert all(e['to'][2]<=-7.5 for e in parts)
        assert all(max(e['from'][0]-x,x-e['to'][0],e['from'][1]-20,20-e['to'][1])>=3 for e in parts)
    base.finish()


def motion():
    assembly('gear',gear,(1,2),24)
    assembly('pulley',pulley,(0,2),belt.PITCH)
    for i in range(25):
        loop=Study('wrap_'+str(i))
        belt.draw(loop,0,pi*(1-cos(i*pi/24))/2)
        loop.finish()


if __name__=='__main__':
    for size in (1,2,3):
        for other in range(size,4):mesh(size,other)
        for key,(_,module) in FAMILIES.items():draw(key,module,size)
    motion()
    preview.write_preview(WORK,['\t'.join([key,name,*m.NAMES]) for key,(name,m) in FAMILIES.items()])
