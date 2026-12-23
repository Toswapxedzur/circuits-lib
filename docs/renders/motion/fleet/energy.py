"""Wrapped, rechargeable cell pack with contrasting end tape and +/- markings.
https://cdn-learn.adafruit.com/downloads/pdf/3d-printed-heel-clips.pdf#page=5
Two power snaps on the carrier. Cell count is illustrative.
"""
from materials import ALLOY,CHALK,IRON,RUBBER
BASE='red'
EYE=(50,56,100)
NAMES=('Foil pack','Twin cell','Short case','Twin straps','Flat pack',
       'Stacked cells','Clip case','End cap')


def draw(b,v):
    w,h,d=((12,5,8),(12,7,8),(10,8,8),(14,6,7),(14,3,8),(12,9,8),
           (12,7,7),(11,6,8))[v]
    b.box(0,4,0,16,1,9,RUBBER)
    shell=(ALLOY,'blue',IRON,ALLOY,CHALK,'blue',RUBBER,CHALK)[v]
    if v==1:
        for z in (-2,2):b.box(0,5,z,w,h,4,shell)
    elif v==5:
        for i in range(3):b.box(0,5+i*3,0,w,3,d,shell)
    else:b.box(0,5,0,w,h,d,shell)
    for side in (-1,1):
        b.box(side*(w+1)/2,5,0,1,h,d,'gold' if v in (0,4,5) else 'red' if side==1 else IRON)
    if v in (3,6):
        for x in (-4,4):
            b.box(x,h+5,0,2,1,d,RUBBER if v==3 else ALLOY)
            for s in (-1,1):b.box(x,5,s*(d+1)/2,2,h+1,1,RUBBER if v==3 else ALLOY)
    b.box(0,h+5,0,5 if v!=7 else 7,1,3,CHALK,up=(['...r.','b.rrr','...r.'] if v!=7 else
              ['.....r.','bbb.rrr','.....r.'],{'r':'D34131','b':'193554'}))
