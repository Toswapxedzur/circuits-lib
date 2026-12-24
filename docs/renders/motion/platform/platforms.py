"""Square-input rotary table studies, Y up, heights in model pixels.
Turntable mounting and thrust support https://www.vexrobotics.com/276-5652.html
Square drives https://kb.vex.com/hc/en-us/articles/360035591372-Using-V5-Shafts
"""
from pathlib import Path
import sys, json
from math import hypot
from itertools import product
HERE=Path(__file__).resolve().parent
M=HERE.parent
sys.path.insert(0,str(M/'fleet'))
import build as fleet
sys.path[:0]=[str(HERE),str(M/'frame'),str(M/'mechanics'),str(M.parent/'catalog')]
from materials import BLUE, ORANGE, ALLOY, IRON
from studies import connected, separate
import column, bridges, discs, surface
sys.path.insert(0,str(M.parent/'baseboard'))
import plain
OUT=Path('display/build/platform')
preview=fleet.preview
parts=preview.model.OUT=preview.compose.OUT=preview.assemble.ART=OUT/'assets/models/parts'
parts.mkdir(parents=True,exist_ok=True)
names=('Full deck',bridges.NAMES[0],'Cross',discs.NAMES[0],
       'Compact',bridges.NAMES[1],'Corner pads',discs.NAMES[1])
models={}
def model(key):
    m=fleet.Assembly(key)
    models[key]=m
    return m

def rail(b,x,y,z,w,h,d,mat,opening,cut=False):
    """Square or rectangular sleeve, without an invisible cap on its opening."""
    side=(w-opening)//2
    end=(d-opening)//2
    assert side*2+opening==w and end*2+opening==d
    for s in (-1,1):
        if s<0 or not cut:
            b.box(x,y,z+s*(d-end)/2,w,h,end,mat)
        b.box(x+s*(w-side)/2,y,z,side,h,opening,mat)

def stand(b,pitch=12,cut=False,posts=True):
    # The same detachable A posts are used for both 3x3 and 5x5 supports.
    for x,z in product((-pitch,pitch),repeat=2):
        if posts and not (cut and z>0):
            post=fleet.Assembly('pillar')
            column.draw(post,0)
            b.data['elements'].extend(preview.model.translated(e,x,-8,z) for e in post.data['elements'])
        if not (cut and z>0):
            rail(b,x,16,z,8,4,8,BLUE,6)
    for s in (-1,1):
        if s<0 or not cut:
            b.box(0,20,s*pitch,2*pitch+8,4,8,BLUE)
        b.box(s*pitch,20,0,8,4,2*pitch-8,BLUE)
    # Side cheeks tie the bearing to the frame and leave the shaft exposed.
    for s in (-1,1):
        b.box(s*(pitch+2)/2,20,0,pitch-10,4,14,BLUE)
    rail(b,0,24,0,20,1,20,ALLOY,12,cut)
    rail(b,0,25,0,20,1,20,IRON,12,cut)

def socket(b,cut=False):
    # At y=24 the end touches a metal shoulder. Four orange walls take torque.
    rail(b,0,16,0,8,8,8,ORANGE,4,cut)
    for face,side in zip(b.data['elements'][-(3 if cut else 4):],
                         ('south','east','west') if cut else ('south','east','north','west')):
        # Highlight the mouth, with progressively darker recesses inside.
        rows=['1'*4]*4+['2'*4]*3+['3'*4]
        if side in ('south','north'):rows=[r*2 for r in rows]
        face['faces'][side]=preview.assemble.sprite([[ORANGE.split()[int(c)]+'FF' for c in row] for row in rows],side)
    b.box(0,24,0,8,2,8,IRON,down=['0'*8]*8)
    b.box(0,26,0,18,2,18,ALLOY)

def deck(b,v):
    if v==0:
        b.box(0,28,0,33,3,33,ORANGE)
        sites=list(product((-12,0,12),repeat=2))
    elif v==2:
        b.box(0,28,0,33,3,9,ORANGE)
        for s in (-1,1):b.box(0,28,10.5*s,9,3,12,ORANGE)
        sites=[(0,0),(12,0),(-12,0),(0,12),(0,-12)]
    elif v==4:
        b.box(0,28,0,21,3,21,ORANGE)
        sites=list(product((-6,6),repeat=2))
    elif v==6:
        # Four small shoes on two steel crossbars leave the load path visible.
        b.box(0,28,0,6,2,20,IRON)
        for s in (-1,1):
            b.box(0,28,s*12,32,2,4,ALLOY)
        sites=list(product((-12,12),repeat=2))
        for x,z in sites:b.box(x,30,z,9,1,9,ORANGE)
    elif v in (1,5):return bridges.draw(b,v//4)
    else:return discs.draw(b,v//4)
    for x,z in sites:b.stud(x,31,z)

def input_bar(b):
    # Stock shaft A, stood upright and seated 8 pixels deep.
    b.box(0,-24,0,4,48,4,ALLOY,
          south=['5443']*10+['6554']*4+['5443']*19+['5544']*8+['4332']*7,
          up='6554 5443 4332 3221')

def append(b,part,dy=0):
    b.data['elements'].extend(preview.model.translated(e,0,dy,0) for e in part.data['elements'])
    assert not part.data['quads']

def generate():
    base=model('frame')
    stand(base)
    shaft=model('drive')
    input_bar(shaft)
    hub=model('hub')
    socket(hub)
    assert connected(base.data['elements']) and connected(hub.data['elements'])
    assert separate(base.data['elements'],hub.data['elements'])
    assert separate(shaft.data['elements'],hub.data['elements'])
    assert sum(connected([e,*shaft.data['elements']]) for e in hub.data['elements'])==5
    # The socket projects below the thrust face. Its entire sweep fits inside
    # both the 12 px bearing opening and the fixed frame at every angle.
    assert hypot(4,4)<6 and hypot(2,2)<3
    for e in base.data['elements']:
        (x,y,z),(u,h,t)=e['from'],e['to']
        assert max(x,-u,z,-t)>=6 and h<=26
    large=model('wide')
    stand(large,24)
    assert connected(large.data['elements'])
    assert separate(large.data['elements'],hub.data['elements'])
    for e in large.data['elements']:
        (x,y,z),(u,h,t)=e['from'],e['to']
        assert max(x,-u,z,-t)>=6 and h<=26
    shapes=set()
    for v in range(8):
        b=model('option_'+str(v))
        stand(b)
        socket(b)
        deck(b,v)
        shapes.add(str(preview.geometry(b)))
        assert all(e['from'][1]>=28 and e['to'][1]<=32 for e in
                   b.data['elements'][len(base.data['elements'])+len(hub.data['elements']):])
        if not b.data['quads']:assert connected(b.data['elements']),v
        top=model('top_'+str(v))
        socket(top)
        deck(top,v)
    assert len(shapes)==8
    # The cutaway removes the front crossbar, two posts and the front
    # bearing and socket walls. All remaining surfaces are the actual solids.
    cut=model('cut')
    stand(cut,cut=True)
    socket(cut,True)
    deck(cut,4)
    input_bar(cut)
    shell=model('bottom')
    stand(shell,posts=False)
    socket(shell)
    deck(shell,4)
    stack=model('stack')
    append(stack,models['top_4'],16)
    append(stack,base)
    append(stack,shaft,-18)
    section=model('section')
    stand(section,cut=True)
    socket(section,True)
    deck(section,4)
    # The four E studs sit under the four central board sites. Openings
    # on the underside are bounded by a one-pixel retaining rim.
    plate=model('load')
    plain.tile(plate,4,2,False,-24,-12,'cloud')
    plate.data['elements']=[preview.model.translated(e,0,28,0) for e in plate.data['elements']]
    for x,z in product((-6,6),repeat=2):
        rail(plate,x,31,z,5,1,5,plain.BLUE,3)
    assert separate(plate.data['elements'],models['top_4'].data['elements'])
    assert connected(plate.data['elements']+models['top_4'].data['elements'])
    sys.path.insert(0,str(M/'field'))
    import powered
    powered.make(sys.modules[__name__])
    for b in models.values():b.finish()
    for v,n in enumerate((9,4,5,4,4,6,4,4)):
        deck_model=models['top_'+str(v)].data
        studs=[e for e in deck_model['elements'] if e['from'][1]==31]
        assert len(studs)==n
        for axis in (0,2):
            assert len({e['from'][axis]%12 for e in studs})==1
        assert all(28<=y<=31 for q in deck_model['quads'] for x,y,z in q['corners'])
    preview.write_preview(OUT,names)
    atlas=json.loads((OUT/'sprites.json').read_text())
    index={}
    def register(rows):return index.setdefault(rows,'panel_%04d'%len(index))
    for key,b in models.items():
        surface.repaint(b.data,atlas,register)
        b.write()
    (OUT/'sprites.json').write_text(json.dumps({v:k for k,v in index.items()}))
    print('Checked eight platforms, two support spans, drive fit and rotating clearance.')

if __name__=='__main__':generate()
