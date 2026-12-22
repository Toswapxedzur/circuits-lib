"""Render-only models of the interchangeable square drives and their belt path."""
from pathlib import Path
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


def mesh():
    # The root octagon misses every opposing tip even at maximum extension.
    assert 10/cos(pi/8)+hypot(13,2)<24
    # Project each potential tooth pair on both sets of local axes.
    # Between samples both tips together travel less than 0.03 px.
    def rect(x,a):
        u,v=cos(a),sin(a)
        return (x+11.5*u,11.5*v),((u,v),(-v,u))
    def gap(a,b):
        (x,y),p=a
        (s,t),q=b
        def extent(axes,u,v):
            return sum(r*abs(u*i+v*j) for r,(i,j) in zip((1.5,2),axes))
        return max(abs(u*(x-s)+v*(y-t))-extent(p,u,v)-extent(q,u,v) for u,v in p+q)
    minimum=24
    for step in range(361):
        a=step*pi/1440
        left=[rect(0,a+i*pi/4) for i in range(8)]
        right=[rect(24,pi/8-a+i*pi/4) for i in range(8)]
        for f in left:
            for g in right:
                if g[0][0]-f[0][0]<6: minimum=min(minimum,gap(f,g))
    assert minimum>.03
    print('Minimum sampled tooth clearance',round(minimum,3))


def draw(key,module):
    shapes=set()
    shaft=Study('axle')
    drive.draw(shaft,0)
    bar=offset(shaft.data['elements'],4)
    for v in range(8):
        b=Study(f'{key}_{v}')
        module.draw(b,v)
        b.finish()
        elements=b.data['elements']
        faces=b.data['quads']
        geometry=(sorted((e['from'],e['to']) for e in elements),[q['corners'] for q in faces])
        shapes.add(str(geometry))
        if key!='belt':
            assert connected(elements) and separate(elements,bar)
            assert sum(connected([e,*bar]) for e in elements)==4
            assert all(max(abs(x),abs(y-20))>=4 for q in faces for x,y,z in q['corners'])
        if key=='pulley':
            assert pulley.PROFILES[v][0]>=5
            for q in faces:
                for x,y,z in q['corners']:
                    if abs(z)<2.5:
                        assert max(abs(x),abs(y-20),(abs(x)+abs(y-20))/2**.5)<=10.00001
        if key=='belt':
            assert all(abs(z)<=2.5 for q in faces for x,y,z in q['corners'])
    assert len(shapes)==8
    print(key,len(shapes),'distinct shapes')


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
    mesh()
    for key,(_,module) in FAMILIES.items():draw(key,module)
    motion()
    preview.write_preview(WORK,['\t'.join([key,name,*m.NAMES]) for key,(name,m) in FAMILIES.items()])
