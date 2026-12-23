"""Generate the forty A–H fleet studies in isolation from the game assets."""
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
WORK=Path('display/build/fleet')
PARTS=[
    ('curve','Curved track'),
    ('turnout','Turnout'),
    ('diamond','Rail crossing'),
    ('grade','Track incline'),
    ('conductor','Third rail'),
    ('overhead','Overhead line'),
    ('railbridge','Rail bridge'),
    ('railtable','Rail turntable'),
    ('flatcar','Wagon chassis'),
    ('hopper','Hopper'),
    ('container','Cargo container'),
    ('hitch','Trailer hitch'),
    ('mast','Forklift mast'),
    ('fork','Cargo fork'),
    ('pallet','Pallet'),
    ('towbar','Tow bar'),
    ('wing','Wing'),
    ('aileron','Aileron'),
    ('tailplane','Tailplane'),
    ('fin','Rudder and fin'),
    ('airscrew','Propeller'),
    ('undercarriage','Landing gear'),
    ('airframe','Fuselage'),
    ('pitot','Airspeed probe'),
    ('mainrotor','Main rotor'),
    ('tailrotor','Tail rotor'),
    ('swash','Swashplate'),
    ('boom','Tail boom'),
    ('skids','Landing skids'),
    ('brushless','Brushless motor'),
    ('esc','Speed controller'),
    ('stabilizer','Flight controller'),
    ('computer','Program board'),
    ('transceiver','Radio link'),
    ('dock','Charging dock'),
    ('energy','Battery pack'),
    ('weigh','Load cell'),
    ('vane','Wind vane'),
    ('rain','Rain gauge'),
    ('beacon','Route beacon'),
]

class IndependentFaces:
    def quad(self,corners,sprite):
        # Adjacent faces can share vertex objects. Isolate before rotating
        # each face, otherwise corners turn once per incident face.
        super().quad([list(p) for p in corners],sprite)


class Assembly(IndependentFaces,LooseDrive):
    pass


class Mounted(IndependentFaces,Study):
    pass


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
        b=Assembly(name) if m.BASE=='loose' else Mounted(name,m.BASE)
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
    lines=[family(k,t,i) for i,(k,t) in enumerate(PARTS,41) if not keys or k in keys]
    if not keys:
        import fit
        lines.extend(fit.examples(Assembly))
        if check:fit.route_checks(Assembly)
    if not check:preview.write_preview(dest,lines)


if __name__=='__main__':
    if sys.argv[1:2]==['--check']:
        with TemporaryDirectory() as tmp:
            build(Path(tmp),sys.argv[2:],True)
    else:build(WORK,sys.argv[1:],False)
