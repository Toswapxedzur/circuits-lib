"""Steering geometry for a pair of passive front wheels."""
from pathlib import Path
from math import atan2,cos,sin,sqrt,pi,degrees,radians,hypot
import sys

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'transmission'))
from models import LooseDrive,Study,preview,connected,separate,rims
from materials import IRON,ALLOY,ORANGE
sys.path[:0]=[str(HERE),str(HERE.parent/'linkage')]
import handwheel,lever,knuckle,caps,rod
sys.path.insert(0,str(HERE.parents[1]/'baseboard'))
import plain

WORK=Path('display/build/steering')
OUT=preview.model.OUT=preview.compose.OUT=preview.assemble.ART=WORK/'assets/models/parts'
OUT.mkdir(parents=True,exist_ok=True)


def check_drive(b):
    bar={'from':[-2,18,-8],'to':[2,22,8]}
    parts=b.data['elements']
    assert separate(parts,[bar]) and connected(parts)
    assert sum(connected([e,bar]) for e in parts)==4
    for q in b.data['quads']:
        assert all(hypot(x,y-20)>sqrt(8) for x,y,z in q['corners'])


def pitman(b,v):
    lever.draw(b,v)
    check_drive(b)
    for x in (-8,8):
        b.box(x,2,5,4,4,6,ALLOY)
        b.box(x,1,8.5,6,6,1,IRON,south='655554 544443 544443 443332 443332 332221')
        b.box(x,2,9.5,4,4,1,ALLOY,south='6554 5113 4113 4332')
    assert connected(b.data['elements'])


def pivot(b,v,axle):
    fixed=Study('crown_'+str(v))
    knuckle.fixed(fixed,v)
    fixed.finish()
    knuckle.moving(b,v)
    head=b.data['elements']
    foot=fixed.data['elements']
    assert connected(head) and connected(foot)
    assert separate(head,foot) and separate(head,axle)
    for e in head:
        x,y,z=e['from']
        X,Y,Z=e['to']
        # The lower housing clears the strip at every steering angle.
        if y<21:
            assert hypot(max(-x,X),max(-z,Z))<6
            assert max(y-16,16-Y,z,-Z)>=3
        if y<24 and Y>21:
            assert hypot(max(-x,X),max(-z,Z))<3
        assert max(-x,X)<=6 and Y<=36
    for e in foot:
        x,y,z=e['from']
        X,Y,Z=e['to']
        if y<21: assert X<=-8
        if Y>24:
            # Project the highest fastener into the steering arm coordinate
            # system at either steering limit. The arm is at most 6 px wide.
            a=radians(25)
            assert -X*cos(a)-max(-z,Z)*sin(a)>6
        if y<24 and Y>21:assert max(x,-X,z,-Z)>=3


def fixed_parts():
    deck=Study('deck')
    plain.tile(deck,7,3,False,-42,-18,'cloud')
    deck.finish()
    base=Study('strip_0','orange')
    base.data['connectors']=[]
    base.finish()
    tower=Study('tower')
    for s in (-1,1):
        tower.box(0,20,4*s,10,3,2,ORANGE)
        tower.box(4*s,20,0,2,3,6,ORANGE)
    tower.finish()
    column=Study('column')
    column.box(0,20,0,4,26,4,ALLOY,up='6554 5443 4332 3221')
    column.finish()
    axle=Study('stub')
    knuckle.spindle(axle)
    axle.finish()
    assert connected(axle.data['elements'])
    assert hypot(3,3)<5 and hypot(4,hypot(3,3))<6 and hypot(4.5,hypot(2,2))<6 and hypot(2,2)<3
    tyre=Study('road_B')
    rims.draw(tyre,1,False)
    caps.draw(tyre,7)
    tyre.finish()
    # The end of the stub passes through H and finishes flush at z=4.5.
    tip={'from':[-2,18,-12],'to':[2,22,4.5]}
    assert separate(tyre.data['elements'],[tip])
    tie=Study('tie_A')
    rod.draw(tie,0,40)
    tie.finish()
    return axle.data['elements']


def steering(theta):
    # Intersect the 16 px steering circle with the 40 px circle about each
    # moving inner pin. Pick the branch through the straight-ahead position.
    result=[degrees(theta)]
    for side in (-1,1):
        x=side*8*cos(theta)+16*sin(theta)
        z=16*cos(theta)-side*8*sin(theta)
        def pose(beta):
            dx=side*48+16*sin(beta)-x
            dz=16*cos(beta)-z
            return dx,dz,hypot(dx,dz)
        lo,hi=radians(-40),radians(40)
        for _ in range(45):
            beta=(lo+hi)/2
            dx,dz,length=pose(beta)
            if (length-40)*side<0:lo=beta
            else:hi=beta
        assert abs(length-40)<1e-8
        # Closest possible tread point to the edge of the central board.
        assert 13.5*cos(beta)-13*abs(sin(beta))>0
        assert abs(beta)<radians(25)
        result.extend((degrees(beta),x,z,degrees(atan2(-dz,dx))))
    return result


def build():
    axle=fixed_parts()
    lines=[]
    for key,name,mod in [('handwheel','Steering wheels',handwheel),
                         ('lever','Steering arms',lever),('knuckle','Steering knuckles',knuckle)]:
        shapes=set()
        for v in range(8):
            b=LooseDrive(key+'_'+str(v))
            if mod is handwheel:
                handwheel.draw(b,v)
                check_drive(b)
                big=LooseDrive('large')
                handwheel.draw(big,v,18)
                check_drive(big)
            elif mod is lever:pitman(b,v)
            else:pivot(b,v,axle)
            b.finish()
            shapes.add(str(preview.geometry(b)))
        print(name,len(shapes))
        assert len(shapes)==len(set(mod.NAMES))==8
        lines.append('\t'.join([key,name,*mod.NAMES]))
    poses=[steering(radians(i/10)) for i in range(-220,221)]
    print('441 steering poses, 40 px each tie, left/right at +22:',poses[-1][1],poses[-1][5])
    rows=[steering(radians(22)*sin(2*pi*i/48)) for i in range(48)]
    (WORK/'poses.tsv').write_text('\n'.join('\t'.join(map(str,row)) for row in rows))
    preview.write_preview(WORK,lines)


if __name__=='__main__':build()
