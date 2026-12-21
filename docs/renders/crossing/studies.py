"""Editable crossing accessories. Generate independent comparison models offline."""
from importlib import import_module
import itertools
import json
import math
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent/'magnetics'))
import generate as preview

WORK = Path('display/build/crossing')
OUT = WORK/'assets/models/parts'
OUT.mkdir(parents=True, exist_ok=True)
preview.model.OUT = preview.compose.OUT = preview.assemble.ART = OUT

FAMILIES = {
    'signal': ('Traffic lights', 'corners:white', '2 × 3', '4 snaps', (-1,0,1,2)),
    'gate': ('Lifting barriers', 'white', '1 × 3', '2 snaps', (0,)),
    'bell': ('Electric bells', 'white', '1 × 3', '2 snaps', (0,1)),
}

# One dim reflection on the upper left of each unlit lens. A lit lens keeps
# its saturated edge and has a much brighter core.
DARK = ('371A26 541926 7B2431 A73136 CC4042 EC6461 F7A69A',
        '40251E 64421E 88541D B6781B D79A25 EFB955 FADC8B',
        '062F31 074637 12624A 15835B 29A36B 5EC692 A1ECCA')
LIT = ('841B26 B8192A E92634 FF3437 FF554C FF8976 FFD8B6',
       'A75809 D07508 F39709 FFAD11 FFBD2C FFE56D FFFFF2',
       '046449 00995D 08BC6B 10DA78 22F482 73FFA4 DAFFDF')


class Crossing(preview.Study):
    def lens(self, x, y, z, size, index, state):
        assert 3 <= size <= 6 and 0 <= index <= 2
        lit = index == state
        paint = LIT[index] if lit else DARK[index]
        def shade(i,j):
            rim = min(i, j, size-1-i, size-1-j)
            if lit:
                return '6' if rim >= 1 else ('4' if i+j < size else '3')
            if (j == 0 and i in (0,1)) or (i == 0 and j == 1):
                return '5' if i+j==1 else '4'
            return '3' if rim else ('1' if i+j >= size else '2')
        face = [''.join(shade(i,j) for i in range(size)) for j in range(size)]
        self.box(x,y,z,size,size,1,paint,south=face)

    def beam(self,x,y,z,w,h,d,band=4,first='red'):
        # Continuous bands fold over the top and underside of the bar.
        def stripe(i):
            return 'red' if (i//band)%2 == int(first!='red') else 'white'
        i=0
        while i<w:
            n=min(band,w-i)
            self.box(x-w/2+i+n/2,y,z,n,h,d,stripe(i),
                     up=['5'*n]+['4'*n]*(d-1),south=['4'*n]+['3'*n]*(h-1))
            i+=n


def hinge(b, spec):
    first, x, y = spec
    m = b.data
    arm = m['elements'][first:]
    m['elements'] = m['elements'][:first]
    assert arm and not m['quads']
    # The motor shaft ends at the back face of the boom. A point on its
    # rectangular cross-section sweeps a circular arc about the axle.
    bounds = []
    for a in arm:
        low, high = a['from'], a['to']
        for p in m['elements']:
            if p['to'][1] > 5:
                assert p['to'][2] <= low[2] or high[2] <= p['from'][2], (m['id'],a,p)
        for u,v in itertools.product(*zip(low[:2],high[:2])):
            r = math.hypot(u-x,v-y)
            phi = math.atan2(v-y,u-x)
            # Endpoints plus every interior extremum in the quarter-turn.
            angles = [phi,phi+math.pi/2]
            angles.extend(t*math.pi/2 for t in range(-2,4) if phi<t*math.pi/2<phi+math.pi/2)
            bounds.extend((x+r*math.cos(t), y+r*math.sin(t)) for t in angles)
    assert min(v for _,v in bounds)>5, m['id']
    for key in ('visual','collision'):
        for i,axis in enumerate(zip(*bounds)):
            m[key]['from'][i]=min(m[key]['from'][i],math.floor(min(axis)))
            m[key]['to'][i]=max(m[key]['to'][i],math.ceil(max(axis)))
    name = m['id']+'_arm'
    (OUT/(name+'.json')).write_text(json.dumps(dict(id=name,elements=arm)))
    m['movables'] = [dict(part=name,at=[0,0,0],bindingType='rotate',channel='spin',
                          axis=[0,0,1],pivot=[x,y,0],degPerUnit=1)]
    b.write()


def family(key):
    title,base,size,snaps,states = FAMILIES[key]
    names, seen = [], set()
    for i,letter in enumerate('ABCDEFGH'):
        artist = import_module(key+('_a' if i<4 else '_e'))
        names.append(artist.NAMES[i%4])
        models = []
        for state in states:
            b = Crossing(key+'_'+letter,base,11)
            b.data['id'] += '_'+str(state)
            first = len(b.data['elements'])
            spec = artist.draw(b,i%4,state)
            for block in b.data['elements'][first:]:
                for edge in ('from','to'):
                    x,y,z=block[edge]
                    assert y%1==0 and x%1==z%1==.5,(b.data['id'],edge,block)
            b.finish()
            models.append(b)
        shape = str(preview.geometry(models[0]))
        assert shape not in seen, (key,letter)
        seen.add(shape)
        if key=='signal':
            for lit in models[1:]:
                assert preview.geometry(lit)==preview.geometry(models[0])
                assert sum(a!=b for a,b in zip(lit.data['elements'],models[0].data['elements']))==1
        if key=='bell':
            assert preview.geometry(models[0])!=preview.geometry(models[1])
        if key=='gate':
            hinge(models[0],spec)
        print(key,letter,names[-1])
    assert len(set(names))==8
    return '\t'.join([key,title,size,snaps,*names])


if __name__=='__main__':
    preview.write_preview(WORK, [family(k) for k in sys.argv[1:] or FAMILIES])
