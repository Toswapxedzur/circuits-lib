"""Steering knuckle. X is the stub axle, Y is the kingpin, +Z points aft."""
from materials import ALLOY, IRON, ORANGE, CHALK

NAMES=('Straight','Twin rails','Broad plate','Offset','Fork',
       'Narrow neck','Braced','End block')
BRASS='50341F 795022 99692B B68942 D5A957 EDC877 FFE7A9'


def fixed(b,v):
    # Crown over the spindle. The orange strip below sits 12 px inboard.
    m=IRON if v in (1,2,4,6) else ALLOY
    b.box(-12,20,0,8,1,10,ORANGE)
    b.box(-9.5,21,0,13,3,10,m)
    b.box(4,21,0,2,3,10,m)
    for s in (-1,1):
        b.box(0,21,4*s,6,3,2,m)
    if v in (0,3,4,7):
        for s in (-1,1):
            b.box(-12,24,s*3,2,1,2,IRON,up='65 32')
    elif v==1:
        for s in (-1,1):
            b.box(-12,24,s*3,6,1,2,ALLOY)
    elif v in (2,6):
        b.box(-12,24,0,6,1,6,ALLOY)
        b.box(-12,25,0,2,1,2,IRON,up='65 32')


def moving(b,v):
    # Four bearing walls clear the rotating corners of the square stub axle.
    m=(IRON,ALLOY,IRON,CHALK,IRON,ALLOY,IRON,ALLOY)[v]
    for s in (-1,1):
        b.box(0,19 if s==1 else 11,0,6,2,10,m)
        b.box(0,13,s*4,6,6,2,m)
    b.box(0,21,0,4,3,4,ALLOY)
    # Plate shapes change without moving the 16 px steering radius.
    metal=(ALLOY,IRON,BRASS,IRON,ALLOY,IRON,ORANGE,IRON)[v]
    def bar(x,z,w,d,y=24,h=4,mat=metal):
        b.box(x,y,z,w,h,d,mat,
              up=['6'+'5'*(w-2)+'4']+['5'+'4'*(w-2)+'3']*(d-2)+['4'+'3'*(w-2)+'2'])
    if v==0:
        bar(0,8,6,22)
    elif v==1:
        bar(0,0,10,6)
        for s in (-1,1):bar(s*4,8,2,10)
        bar(0,16,10,6)
    elif v==2:
        bar(0,8,10,24,24,2)
        bar(0,16,8,6,26,2,IRON)
    elif v==3:
        bar(0,0,8,6)
        bar(2,8,4,10)
        bar(0,16,8,6)
    elif v==4:
        bar(0,2,6,10)
        bar(0,8,12,2)
        for s in (-1,1):bar(s*5,11,2,4)
        bar(0,16,12,6)
    elif v==5:
        bar(0,0,8,8)
        bar(0,9,4,10,24,2,ALLOY)
        bar(0,16,6,4)
    elif v==6:
        bar(0,8,8,22,24,2,IRON)
        for s in (-1,1):bar(s*3,5,2,16,26,2,ALLOY)
        bar(0,16,8,6,26,2)
    elif v==7:
        bar(0,4,4,14)
        bar(0,15,10,8,24,4,BRASS)
    # A removable head retains the 4 px thick eye with one pixel each side.
    b.box(0,28,16,4,6,4,ALLOY)
    b.box(0,34,16,6,1,6,IRON,up='655554 544443 544443 443332 443332 332221')
    b.box(0,35,16,4,1,4,ALLOY,up='6554 5113 4113 4332')


def spindle(b):
    b.box(9,14,0,27,4,4,ALLOY,east='6554 5443 4332 3221',
          up=['6'*5+'5'*21+'4']+['5'*5+'4'*21+'3']*2+['4'*5+'3'*21+'2'])
    # Both thrust collars turn within the 5 px space below the crown.
    for x in (-3.5,3.5):
        for s in (-1,1):
            b.box(x,18 if s>0 else 13,0,1,1,6,IRON)
            b.box(x,14,2.5*s,1,4,1,IRON)
