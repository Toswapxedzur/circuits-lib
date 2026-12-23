"""Robot dock with a locating face and two exposed charge contacts.
https://homesupport.irobot.com/s/article/30178
"""
from materials import ALLOY,CHALK,IRON,RUBBER
BASE='red'
EYE=(38,52,111)
NAMES=('Twin springs','Wall pads','Floor pads','Side guides','Low ramp',
       'Centre guide','Split towers','Long rails')


def draw(b,v):
    span=(15,15,15,15,13,15,15,15)[v]
    d=(12,7,14,15,10,13,9,17)[v]
    b.box(0,4,d/2-4,span,2,d,IRON)
    height=(10,14,6,8,4,9,12,6)[v]
    mat=CHALK if v in (0,3,5,6) else RUBBER
    if v==6:
        for x in (-4,4):b.box(x,6,-2,5,height,4,mat)
    else:
        b.box(0,6,-2,span,height,4,mat)
        if height>=6:b.box(0,6+height-3,.5,4,2,1,RUBBER if mat==CHALK else ALLOY)
    for s in (-1,1):
        if v in (1,6):
            b.box(s*4,8,.5,3,7,1,'gold')
        else:
            length=(4,0,5,6,4,6,0,11)[v]
            h=2 if v in (0,5) else 1
            b.box(s*3.5,6,(d-4)/2,3,h,length,'gold',up=['654']*length)
            if v==0:b.box(s*3.5,6,1,3,4,2,ALLOY)
        if v==3:b.box(6.5*s,6,5.5,2,3,11,CHALK)
    if v==4:b.box(0,4,d-3,13,1,2,IRON)
    if v==5:b.box(0,6,4,2,3,8,CHALK)
