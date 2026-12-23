"""Contact bumper with switch behind the impact bar.
https://ca.robotshop.com/products/lynxmotion-bmp01-bumper-switch-assembly
Normally open. Two snap terminals.
"""
from materials import ALLOY,IRON,RUBBER,CHALK
BASE='teal'
EYE=(39,75,110)
NAMES=('Twin rods','Centre stem','Split pads','Corner guards','Spring blade',
       'Full width','Short paddle','Offset feeler')


def draw(b,v):
    w=(13,9,15,13,13,15,9,11)[v]
    b.box(0,4,0,w,4,6,RUBBER)
    for s in (-1,1):b.box(s*(w-3)/2,8,0,2,1,2,ALLOY,up='64 32')
    xs=((-4,4),(0,),(-5,5),(-4,4),(0,),(-6,6),(0,),(-3,))[v]
    length=(6,8,6,5,6,4,4,10)[v]
    for x in xs:
        b.box(x,5,4,3,2,2,'red')
        b.box(x,5,5+(length-2)/2,1 if v==7 else 2,2,length-2,ALLOY)
    z=3+length
    if v==2:
        for x in xs:b.box(x,4,z+1.5,9,4,3,RUBBER)
    elif v==7:
        b.box(-3,4,z+1,5,4,2,RUBBER)
    else:
        span=(23,17,0,25,27,33,11,0)[v]
        depth=1 if v==4 else 3
        b.box(0,4,z+depth/2,span,4,depth,ALLOY if v==4 else RUBBER)
        if v in (0,5,6):
            b.box(0,5,z+depth+.5,span-2,2,1,IRON)
        if v==3:
            for s in (-1,1):b.box(s*11,4,z-2,3,4,4,RUBBER)
        if v==4:
            for s in (-1,1):b.box(s*11,4,z+2,5,4,2,RUBBER)
