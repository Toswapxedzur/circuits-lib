"""Render-only mechanical models. All dimensions are model pixels."""
import sys
from pathlib import Path
from itertools import product
from math import sqrt
import axle,bearing,hub,wheels

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'magnetics'))
import generate as preview
WORK=Path('display/build/motion')
OUT=preview.model.OUT=preview.compose.OUT=preview.assemble.ART=WORK/'assets/models/parts'
OUT.mkdir(parents=True,exist_ok=True)
Study=preview.Study

MOUNTS={
    'orange':'Mechanical', 'blue':'Structure', 'red':'Power', 'yellow':'Passives',
    'lime':'Controls', 'teal':'Sensors', 'cyan':'Meters', 'violet':'Logic',
    'purple':'Audio', 'white':'Light and optics',
}

FAMILIES={
    'road':('Rubber wheel',wheels.ROAD),
    'rail':('Train wheel',wheels.RAIL),
    'axle':('Axle',axle.NAMES),
    'bearing':('Bearing',bearing.NAMES),
    'hub':('Wheel hub',hub.NAMES),
}


def make(key,v):
    b=Study(key+'_'+str(v),'orange' if key=='bearing' else 'loose')
    # The mechanical foot retains the standard strip, post and socket geometry.
    b.data['connectors']=[]
    if key in ('road','rail'):
        wheels.draw(b,v,key=='rail')
    else:
        {'bearing':bearing,'axle':axle,'hub':hub}[key].draw(b,v)
    b.finish()
    return b.data['elements']


def offset(parts,y=0,z=0):
    return [preview.model.translated(e,0,y,z) for e in parts]


def separate(left,right):
    return all(any(a>=d or c>=b for a,b,c,d in zip(p['from'],p['to'],q['from'],q['to']))
               for p,q in product(left,right))


def connected(parts):
    # Require shared face area, not a corner or edge touching a neighbour.
    def touches(p,q):
        overlap=[min(b,d)-max(a,c) for a,b,c,d in zip(p['from'],p['to'],q['from'],q['to'])]
        return min(overlap)==0 and overlap.count(0)==1
    todo=list(parts)
    seen=[todo.pop()]
    while seen:
        block=seen.pop()
        for i in reversed(range(len(todo))):
            if touches(block,todo[i]):
                seen.append(todo.pop(i))
    return not todo


def verify(models):
    # Check each mating pair once. The full swept shaft lies inside the
    # radius of its corners. The stop, wheel and hub clear the foot axially.
    for i in range(4):
        foot=models['bearing',i]
        assert all(e['from'][2]>=-4.5 and e['to'][2]<=4.5 for e in foot)
        assert all(e['from'][2]>=-2.5 for e in models['hub',i])
        for e in foot:
            x,y,z=e['from']
            a,b,c=e['to']
            assert max(x,-a,y-16,16-b)>=2.5 or (z>=24 or c<=-24)
        assert 1.5*sqrt(2)<2.5
        for j in range(4):
            shaft=models['axle',j]
            assert shaft[0]['from']==[-1.5,14.5,-24] and shaft[0]['to']==[1.5,17.5,24]
            assert separate(shaft,foot)
            for e in shaft[1:]: assert e['to'][2]<=-20
            assert separate(shaft,offset(models['hub',i],-4,19.5))
        for style in ('road','rail'):
            rim=models[style,i]
            for j in range(4):
                assert separate(rim,models['hub',j]),(style,i,j)
                assert separate(offset(rim,-4,19.5),models['axle',j])
            assert min(e['from'][2] for e in rim)+19.5>4.5
    print('8 wheels × 4 hubs × 4 axles × 4 bearings. Pairwise fit and swept shaft checked.')


def demo(models,key,v):
    # The shaft, keyed hub and wheel share a single rotating transform.
    for gap in (0,14):
        b=Study(key+('_open' if gap else '_fit'))
        b.data['elements']=offset(models['bearing',v],4)
        turn=Study(key+'_rotor')
        turn.data['elements']=offset(models['axle',v],4,-gap)
        turn.data['elements']+=offset(models[key,v],0,19.5+gap)
        turn.data['elements']+=offset(models['hub',v],0,19.5+2*gap)
        if gap:
            b.data['elements']+=turn.data['elements']
        else:
            turn.finish()
            b.data['movables'].append(dict(part=turn.data['id'],at=[0,0,0],bindingType='rotate',
                    axis=[0,0,1],channel='spin',pivot=[0,20,0],degPerUnit=1))
        b.finish()


if __name__=='__main__':
    models={(k,i):make(k,i) for k in FAMILIES for i in range(4)}
    for k in FAMILIES:
        assert len({str(models[k,i]) for i in range(4)})==4
    for key,parts in models.items():
        assert connected(parts),key
    verify(models)
    for colour in MOUNTS:
        strip=Study('key_'+colour,colour)
        strip.data['connectors']=[]
        strip.finish()
    (WORK/'key.tsv').write_text(''.join(f'{colour}\t{name}\n' for colour,name in MOUNTS.items()))
    demo(models,'road',1)
    demo(models,'rail',3)
    preview.write_preview(WORK,['\t'.join([key,title,*names]) for key,(title,names) in FAMILIES.items()])
