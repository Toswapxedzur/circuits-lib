"""Isolated offline study for the octagonal wheel family."""
from pathlib import Path
import sys
from math import sqrt
from itertools import product

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent))
from studies import Study, separate, connected, offset, preview
sys.path.insert(0,str(HERE))
import rims, caps, support, drive

WORK=Path('display/build/octagon')
OUT=preview.model.OUT=preview.compose.OUT=preview.assemble.ART=WORK/'assets/models/parts'
OUT.mkdir(parents=True,exist_ok=True)
FAMILIES={
    'road':('Road wheels',rims.ROAD),
    'rail':('Train wheels',rims.RAIL),
    'axle':('Square shafts',drive.NAMES),
    'bearing':('Bearings',support.NAMES),
    'hub':('Wheel hubs',caps.NAMES),
}


def make(key,v):
    b=Study(key+'_'+str(v),'orange' if key=='bearing' else 'loose')
    b.data['connectors']=[]
    if key in ('road','rail'):
        rims.draw(b,v,key=='rail')
    else:
        {'bearing':support,'axle':drive,'hub':caps}[key].draw(b,v)
    b.finish()
    return b.data


# A separating plane proves a flat polygon clears a rectangular solid.
# The four horizontal directions include the 45-degree rims. Contact is allowed.
def clears(points,box):
    low,high=box['from'],box['to']
    if min(p[2] for p in points)>=high[2] or max(p[2] for p in points)<=low[2]:
        return True
    for a,b in ((1,0),(0,1),(1,1),(1,-1)):
        extent=[a*x+b*y for x,y in product(*zip(low[:2],high[:2]))]
        face=[a*x+b*y for x,y,z in points]
        if min(face)>=max(extent)-1e-5 or max(face)<=min(extent)+1e-5:
            return True
    return False


def verify(models):
    # Fixed coaxial placement. The rotational envelope of the shaft clears
    # the support, and all rotor attachments lie beyond the bearing depth.
    for k in FAMILIES:
        assert len({str((models[k,i]['elements'],models[k,i]['quads'])) for i in range(8)})==8
    for (key,v),model in models.items():
        boxes=model['elements']
        assert connected(boxes),(key,v)
        if key=='axle':
            assert boxes[0]['from']==[-2,14,-24] and boxes[0]['to']==[2,18,24]
            assert all(b['to'][2]<=-16 for b in boxes[1:])
        if key=='bearing':
            for e in boxes:
                x,y,z=e['from']
                a,b,c=e['to']
                assert -4.5<=z<c<=4.5 and max(x,-a,y-16,16-b)>=3>2*sqrt(2)
        if key in ('road','rail'):
            faces=[q['corners'] for q in model['quads']]
            radius=12 if key=='road' else 14
            seat={'from':[-4,16,-2.5],'to':[4,24,2.5]}
            for face in faces:
                assert clears(face,seat)
                assert all(z>=-5.5 for x,y,z in face)
            # Each of the eight outer flats contains a full-width central
            # sprite with two edge strips clipped at the mitre.
            half=int(radius*rims.K)
            for k in range(8):
                z=-4.5 if key=='rail' else model['visual']['from'][2]
                start=rims.pt(k,-half,radius,z)
                end=rims.pt(k,half,radius,z)
                assert any(p[0]==start and p[1]==end for p in faces)
                for sign in (-1,1):
                    tip=rims.pt(k,sign*radius*rims.K,radius,z)
                    assert tip==rims.pt((k+sign)%8,-sign*radius*rims.K,radius,z)
                    assert any(tip in p for p in faces)
            for h in range(8):
                hub=models['hub',h]['elements']
                assert separate(boxes,hub)
                assert all(e['from'][2]>=-2.5 for e in hub)
                assert all(clears(face,e) for e in hub for face in faces)
                shaft=models['axle',h]['elements']
                assert separate(offset(boxes,-4,19.5),shaft)
        if key=='hub':
            for j in range(8):
                assert separate(offset(boxes,-4,19.5),models['axle',j]['elements'])
    print('Checked 40 alternatives, keyed interfaces and swept shaft clearance.')


def demo(models,key,v,sv,bv,hv):
    for gap in (0,14):
        base=Study(key+('_open' if gap else '_fit'))
        base.data['elements']=offset(models['bearing',bv]['elements'],4)
        rotor=base if gap else Study(key+'_rotor')
        rotor.data['elements']+=offset(models['axle',sv]['elements'],4,-gap)
        rotor.data['elements']+=offset(models[key,v]['elements'],0,19.5+gap)
        rotor.data['elements']+=offset(models['hub',hv]['elements'],0,19.5+2*gap)
        for face in models[key,v]['quads']:
            rotor.data['quads'].append(dict(face,corners=[[x,y,z+19.5+gap] for x,y,z in face['corners']]))
        if not gap:
            rotor.finish()
        base.finish()


if __name__=='__main__':
    models={(k,i):make(k,i) for k in FAMILIES for i in range(8)}
    verify(models)
    demo(models,'road',1,0,2,7)
    demo(models,'rail',0,0,2,7)
    preview.write_preview(WORK,['\t'.join([key,title,*names]) for key,(title,names) in FAMILIES.items()])
