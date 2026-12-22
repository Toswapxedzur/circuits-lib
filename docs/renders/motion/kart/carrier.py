"""Fixed rear wheel hangers, mirrored about the kart centre line."""
from materials import ORANGE, ALLOY, IRON, CHALK

NAMES=('Flat cap','Twin straps','Box section','Split cap',
       'Narrow neck','Raised rib','Flanged','Twin lugs')


def draw(b,v):
    # Two collars on the selected stub shaft straddle a 6 px bearing.
    # The four walls leave a 6 x 6 opening for the rotating 4 x 4 axle.
    m=(IRON,ALLOY,IRON,IRON,ALLOY,IRON,CHALK,IRON)[v]
    for side in (-1,1):
        b.box(0,19 if side>0 else 11,0,6,2,10,m)
        b.box(0,13,side*4,6,6,2,m)
    # The inboard root sits over the centre of a three-stud orange strip.
    b.box(-12,20,0,8,1,12,ORANGE)

    def bridge(x,y,w,h,d,metal,z=0):
        face=['6'+'5'*(w-2)+'4']+['5'+'4'*(w-2)+'3']*(d-2)+['4'+'3'*(w-2)+'2']
        b.box(x,y,z,w,h,d,metal,up=face)

    def bolts(x,y,d):
        for side in (-1,1):
            b.box(x,y,side*d,2,1,2,ALLOY,up='65 32')

    if v==0:
        bridge(-6,21,18,3,10,ALLOY)
    elif v==1:
        for z in (-3,3):
            bridge(-6,21,18,3,3,IRON,z)
        bolts(-12,24,3)
    elif v==2:
        bridge(-6,21,18,1,10,ALLOY)
        bridge(-6,26,18,1,10,ALLOY)
        for x in (-13,1):
            bridge(x,22,4,4,10,IRON)
    elif v==3:
        bridge(-6,21,18,2,10,IRON)
        bridge(-6,23,18,2,10,ALLOY)
        for x in (-12,0):bolts(x,25,3)
    elif v==4:
        bridge(-12,21,8,4,12,IRON)
        bridge(-5.5,21,5,3,4,ALLOY)
        bridge(0,21,6,4,10,IRON)
        bolts(-12,25,3)
    elif v==5:
        bridge(-6,21,18,2,10,IRON)
        bridge(-6,23,18,3,3,ORANGE)
        bolts(-12,23,3)
    elif v==6:
        bridge(-6,21,18,2,6,CHALK)
        for x in (-12,0):
            bridge(x,23,6,2,10,IRON)
            bolts(x,25,3)
    elif v==7:
        bridge(-6,21,18,3,6,ALLOY)
        for z in (-5,5):
            bridge(-12,21,6,3,4,IRON,z)
        bolts(-12,24,5)
