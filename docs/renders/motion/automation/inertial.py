"""The sensing package and printed orientation axes follow six-axis breakout boards.
https://www.adafruit.com/product/4438
Two supply contacts plus clock and data. Orientation mark is on the package.
"""
from materials import ALLOY,CHALK,RUBBER
BASE='corners:teal'
EYE=(32,96,95)
NAMES=('Axis chip','Silver base','Side ports','Square carrier','Stand off','Long case',
       'Ceramic rim','Twin tabs')
INK={'x':'FFD17A','z':'EEF7FF','o':'95C2EA'}
MARK='444z443 44zzz43 444z443 444z4x3 4ooxxxx 4oo44x3 4333332'

def draw(b,v):
    w,d,h=((11,13,1),(13,11,2),(15,13,1),(13,15,1),(11,15,1),(11,17,3),
           (13,13,2),(15,11,1))[v]
    y=4
    if v==4:
        for x in (-4,4):
            for z in (-6,6):b.box(x,y,z,2,2,2,ALLOY)
        y+=2
    mat=('green',ALLOY,'black','blue','green',RUBBER,CHALK,'black')[v]
    b.box(0,y,0,w,h,d,mat)
    y+=h
    if v in (1,3,5):b.box(0,y,0,9,1,9,CHALK if v!=1 else RUBBER);y+=1
    b.box(0,y,0,7,(1,2,2,1,2,1,3,2)[v],7,RUBBER,up=(MARK,INK))
    for s in (-1,1):
        if v==2:
            b.box(5.5*s,y,0,3,3,6,CHALK)
        if v in (3,4,5):
            b.box(0,y-1 if v in (3,5) else y,6*s,5,1,1,'gold',up='50505')
        if v in (0,1,6,7):
            for z in (-2,0,2):b.box(s*(5 if v==1 else 4.5),y if v!=1 else y-1,z,1,1,1,ALLOY)
        if v==7:
            b.box(s*6,y,0,2,1,7,'gold')
        if v==6:
            b.box(0,y,5*s,9,2,1,CHALK)
