"""One stud strip, two mechanical snaps and an interchangeable sliding carriage."""
from materials import ORANGE, ALLOY, IRON, CHALK

NAMES=('Low saddle','Twin bars','End shoes','Channel',
       'Overhead','Wide guide','Box frame','Split block')
BRASS='50341F 795022 99692B B68942 D5A957 EDC877 FFE7A9'
# Height of each horizontal guide, its vertical thickness and its depth.
RAILS=(((9,2,4),), ((9,2,2),(21,2,2)), ((9,2,3),), ((8,4,4),),
       ((21,3,4),), ((9,2,6),), ((9,3,4),(20,3,4)), ((10,2,3),))
WIDTH=(10,8,12,10,10,12,10,12)
PAINT=(IRON,BRASS,IRON,CHALK,ALLOY,ALLOY,IRON,IRON)


def frame(b,v):
    rail=RAILS[v]
    top=max(y+h for y,h,d in rail)
    upright=IRON if v in (1,3,5,6) else ORANGE
    foot=16 if v in (0,3,6) else 12
    b.box(0,4,0,foot,2,7,ORANGE)
    b.box(0,6,0,34,1,8 if v==5 else 6,IRON if v!=4 else ALLOY)
    for s in (-1,1):
        # The end stops leave a full pixel beyond the longest moving shoe.
        height=top+1 if v!=6 else top+2
        d=8 if v==5 else 6
        b.box(s*16,7,-1 if v==5 else 0,2,height-7,d,upright)
        if v in (1,4,6):
            b.box(s*16,top-1,-3.5,2,2,1,ALLOY,north='65 32')
        if v in (2,5,7):
            b.box(s*16,height,0,2,1,2,ALLOY,up='65 32')
    for y,h,d in rail:
        material=IRON if v==3 else ALLOY
        face=['6'*4+'5'*10+'6'*4+'5'*11+'4']+['4'*30]*(h-2)+['3'*30]
        b.box(0,y,-1 if v==5 else 0,30,h,d,material,south=face)
    if v==6:
        b.box(0,24,0,30,1,5,IRON)
    if v==4:
        # Rear tie below the suspended carriage.
        b.box(0,7,-2,30,2,2,IRON)


def shoe(b,v,y,h,d,x,w):
    # Each closed slide surrounds the bar on four sides. The faces at y and
    # y+h bear on the track. The two side strips prevent lateral escape.
    m=PAINT[v]
    z=-1 if v==5 else 0
    side=(d+1)/2
    for s in (-1,1):
        b.box(x,y,z+side*s,w,h,1,m)
    b.box(x,y-1,z,w,1,d+2,m)
    b.box(x,y+h,z,w,1,d+2,m)


def carriage(b,v):
    w=WIDTH[v]
    for y,h,d in RAILS[v]:
        if v in (2,7):
            for s in (-1,1):
                shoe(b,v,y,h,d,s*4,4)
        else:
            shoe(b,v,y,h,d,0,w)
    if v==0:
        b.box(0,12,0,8,8,6,ORANGE)
        b.box(0,20,0,8,1,4,IRON)
    elif v==1:
        b.box(0,12,0,6,8,6,IRON)
        b.box(0,12,-3.5,6,8,1,BRASS)
    elif v==2:
        b.box(0,12,0,12,2,5,ALLOY)
        b.box(0,14,0,6,5,6,IRON)
        b.box(0,19,0,6,1,4,ALLOY)
    elif v==3:
        b.box(0,13,0,8,6,6,CHALK)
        b.box(0,19,0,10,1,6,IRON)
    elif v==4:
        b.box(0,13,0,8,7,6,IRON)
        b.box(0,12,0,8,1,5,ORANGE)
    elif v==5:
        b.box(0,12,-1,12,1,8,IRON)
        b.box(0,13,0,10,6,6,ALLOY)
        for s in (-1,1):
            b.box(s*4,19,0,2,1,3,IRON,up='65 54 32')
    elif v==6:
        b.box(0,13,0,10,6,6,ORANGE)
    else:
        b.box(0,13,0,12,6,6,BRASS)
        for s in (-1,1):
            b.box(s*5,19,0,2,2,4,IRON)
        b.box(0,19,0,8,1,4,ALLOY)
