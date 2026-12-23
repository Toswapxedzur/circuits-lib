"""Passive yellow route transponder across a tie. No wired power pins.
https://ecosystem.siemens.com/media/download/72fa7917f8e8fa650784a8ebb5852188#page=2
A programmed reader on the vehicle can identify the marker as it passes.
"""
from materials import BLUE,IRON,ALLOY,RUBBER
BASE='loose'
EYE=(87,89,50)
NAMES=('Tag','Split plate','Side lugs','Twin clamps','Sealed lid','Flush tag',
       'End bolts','Twin tags')


def draw(b,v):
    # X along the rails, Z across. Underside seats on a 6 px wide tie.
    w,d=(10,22) if v in (1,4) else (8,24) if v in (0,5,7) else (9,20)
    b.box(0,8,0,6,1,28,BLUE)
    if v==7:
        for s in (-1,1):b.box(0,9,6.5*s,w,2,11,'gold')
    else:
        b.box(0,9,0,w,1 if v==5 else 2,d,'gold')
    if v==0:b.box(0,11,0,5,1,14,'gold')
    if v==1:
        for s in (-1,1):b.box(0,11,5.5*s,8,1,9,'gold')
    if v in (2,6):
        for s in (-1,1):
            b.box(0,9,s*12,8 if v==2 else 4,1,4,IRON)
            b.box(0,10,s*12,2,1,2,ALLOY)
    if v==3:
        for s in (-1,1):b.box(0,11,s*8,9,1,2,IRON)
    if v==4:
        b.box(0,11,0,w-2,1,d-2,RUBBER)
        b.box(0,12,0,w-4,1,d-4,'gold')
    if v==5:
        for s in (-1,1):b.box(0,10,9*s,2,1,2,ALLOY)
