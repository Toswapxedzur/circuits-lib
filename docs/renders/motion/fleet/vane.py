"""Wind direction arm with rear fin and forward counterweight.
https://www.youngusa.com/product/wind-sentry/
Three snaps for supply, direction and return.
"""
from materials import ALLOY,IRON,CHALK,RUBBER
BASE='radio:teal'
EYE=(40,43,114)
NAMES=('Paddle','Signal tail','Twin vanes','Flag','Balanced','Low profile',
       'Twin tips','Arrow')


def draw(b,v,span=30):
    assert span%2==0 and span>=26
    z=-4
    y=(18,16,16,19,14,11,17,16)[v]
    b.box(0,4,z,8,2,7,IRON)
    b.box(0,6,z,3,y-9,3,ALLOY)
    b.box(0,y-3,z,5,3,5,RUBBER)
    b.box(0,y,z,span,2,2,CHALK if v==1 else ALLOY)
    b.box(0,y+2,z,3,1,3,IRON)
    n=span//2
    if v in (1,6,7):
        for k in range(3):
            b.box(-n-2*k-1,y-2+k,z,2,6-2*k,2,'red')
    else:
        b.box(-n-2,y-1,z,4,4,4,RUBBER if v in (0,4) else 'red')
    if v in (2,6):
        b.box(n-4,y+2,z,8,1,8,ALLOY)
        for s in (-1,1):b.box(n-4,y+3,z+3.5*s,8,5,1,CHALK if v==2 else 'red')
    else:
        length=(10,11,8,12,8,12,8,9)[v]
        h=(5,4,4,7,6,3,5,4)[v]
        mat='red' if v in (1,3) else CHALK
        b.box(n-length/2,y+2,z,length,h,1,mat)
        if v!=3:b.box(n-length/2,y-h,z,length,h,1,mat)
        if v in (1,7):b.box(n-.5,y+2,z+1,1,h,1,CHALK if v==1 else 'red')
