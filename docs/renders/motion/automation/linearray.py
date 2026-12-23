"""Three adjacent emitter / receiver pairs.
https://www.pololu.com/product/2456
Two supply posts and three independent outputs. Mount face down to follow a line.
"""
from materials import ALLOY,IRON,RUBBER,CHALK
BASE='panel:teal'
EYE=(32,103,86)
NAMES=('Paired eyes','Split rows','Shaded','Wide bar','Deep cells','Pale sockets',
       'Flush strip','Centre ahead')


def draw(b,v):
    z=-4
    d=(8,10,10,7,10,9,6,11)[v]
    b.box(0,4,z,15,1,d,'green' if v in (0,1,4,7) else IRON)
    if v in (3,6):b.box(0,5,z,15,1 if v==6 else 3,d,RUBBER)
    if v==2:
        for k in (-1,1):b.box(0,5,z+4.5*k,15,5,1,IRON)
    if v==4:
        for x in (-7,-2,2,7):b.box(x,5,z,1,5,9,RUBBER)
    for x in (-5,0,5):
        centre=z+(2 if x==0 else -2) if v==7 else z
        h=(2,1,3,3,1,3,1,2)[v]
        if v not in (1,3,6):
            b.box(x,5,centre,3 if v==4 else 4,h,6,CHALK if v==5 else RUBBER)
        for s in (-1,1):
            c=centre+s*(3 if v==1 else 1.5)
            if v==1:b.box(x,5,c,4,h,4,RUBBER if s<0 else CHALK)
            b.box(x,5+h,c,3 if v in (2,3,6) else 2,1 if v!=1 else 2,2,
                  'blue' if s<0 else IRON,up='654 543' if s<0 and v in (2,3,6) else
                  '65 54' if s<0 else '410 210' if v in (2,3,6) else '41 20')
        if v in (0,5):b.box(x,5,z-3.5,3,1,1,ALLOY,up='525')
