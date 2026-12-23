"""Three leads and a flat sensing face, following
https://www.adafruit.com/product/158
"""
from materials import ALLOY,IRON,RUBBER
BASE='radio:teal'
EYE=(44,55,102)
NAMES=('Three leads','Low package','Straight probe','Raised paddle',
       'Sealed tab','Offset head','Long nose','Clip mount')
POLE={'r':'FA6A53','b':'71BEF6'}

def draw(b,v):
    w,h,d=((7,6,3),(7,5,3),(5,7,3),(9,6,3),(9,7,4),(7,6,3),(5,5,9),(7,6,3))[v]
    z=-4
    lead=(4,1,6,2,2,3,2,2)[v]
    if v in (3,5,7):
        b.box(0,4,z,13,1,7,'green' if v!=7 else IRON)
    y=5 if v in (3,5,7) else 4
    x=2 if v==5 else 0
    for k in (-2,0,2):b.box(k+x,y,z,1,lead,1,ALLOY)
    y+=lead
    if v==3:b.box(0,y,z-2,11,8,1,'green')
    if v==7:
        for s in (-1,1):b.box(s*4,5,z,1,5,3,IRON)
    rows=[list('5'+'4'*(w-2)+'3')]+[list('4'+'3'*(w-2)+'2') for _ in range(h-2)]
    rows.append(list('2'*w))
    rows[2][w//2-1:w//2+2]='rrb'
    b.box(x,y,z,w,h,d,RUBBER,south=([''.join(row) for row in rows],POLE))
    if v==4:b.box(0,y+h,z,w,1,d,ALLOY)
