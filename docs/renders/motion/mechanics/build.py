"""Generate the twenty A–H mechanics studies in isolation from the game assets."""
import sys
from itertools import product
from math import hypot
from pathlib import Path
from importlib import import_module
from tempfile import TemporaryDirectory

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'transmission'))
from models import LooseDrive,Study,preview,connected
sys.path.insert(0,str(HERE))
WORK=Path('display/build/mechanics')
PARTS=[
    ('bevel','Bevel gear'),('worm','Worm screw'),('rack','Gear rack'),
    ('differential','Differential'),('clutch','Clutch'),('universal','Universal joint'),
    ('chain','Drive chain'),('sprocket','Sprocket'),
    ('spring','Compression spring'),('shock','Shock absorber'),('wishbone','Suspension arm'),
    ('hinge','Hinge'),('balljoint','Ball joint'),('turntable','Turntable'),
    ('cross','Cross joint'),('gearmotor','Geared motor'),
    ('liveaxle','Driven axle'),('adapter','Motor adapter'),
    ('accelerator','Accelerator pedal'),('brakepedal','Brake pedal')
]


def scale(b,eye):
    x,y,z=eye
    radius=hypot(x,z)
    view=hypot(y,radius)
    vertices=[p for e in b.data['elements'] for p in product(*zip(e['from'],e['to']))]
    vertices.extend(p for q in b.data['quads'] for p in q['corners'])
    projected=[((a*z-c*x)/radius,(h*radius-y*(a*x+c*z)/radius)/view)
               for a,h,c in vertices]
    w,d=[max(col)-min(col) for col in zip(*projected)]
    return int(min(474/w,378/d))


def family(key,title,n):
    m=import_module(key)
    assert len(m.NAMES)==len(set(m.NAMES))==8
    shapes=set()
    zoom=24
    for i in range(8):
        name=key+'_'+str(i)
        b=LooseDrive(name) if m.BASE=='loose' else Study(name,m.BASE)
        b.data['connectors']=[]
        m.draw(b,i)
        b.finish()
        zoom=min(zoom,scale(b,m.EYE))
        if not b.data['quads'] and not connected(b.data['elements']):
            raise AssertionError(('Check contact',name))
        shapes.add(str(preview.geometry(b)))
    assert len(shapes)==8,(key,len(shapes))
    print(n,key,'8 geometries')
    return '\t'.join(map(str,[n,key,title,*m.EYE,zoom,*m.NAMES]))


def build(dest,keys,check):
    out=preview.model.OUT=preview.compose.OUT=preview.assemble.ART=dest/'assets/models/parts'
    out.mkdir(parents=True,exist_ok=True)
    assert set(keys)<=set(dict(PARTS)),keys
    lines=[family(k,t,i) for i,(k,t) in enumerate(PARTS,1) if not keys or k in keys]
    if not check:preview.write_preview(dest,lines)


if __name__=='__main__':
    if sys.argv[1:2]==['--check']:
        with TemporaryDirectory() as tmp:
            build(Path(tmp),sys.argv[2:],True)
    else:build(WORK,sys.argv[1:],False)
