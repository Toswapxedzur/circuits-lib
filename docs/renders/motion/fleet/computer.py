"""Two pin rows, processor, program connector and reset switch.
https://pip-assets.raspberrypi.com/categories/610-raspberry-pi-pico/documents/RP-008307-DS-2-pico-datasheet.pdf#page=7
Power, ground, two-wire bus and a separate direct output.
"""
from materials import IRON,CHALK,ALLOY,RUBBER
BASE='panel:violet'
EYE=(34,108,99)
NAMES=('Pin rows','Carrier','Low socket','Dual chip','Edge pins',
       'Shield','Reset key','Raised board')


def draw(b,v):
    w,d,h=((13,11,1),(15,11,1),(11,10,1),(15,10,2),(15,11,1),(13,11,2),
           (13,11,1),(13,11,1))[v]
    z=-4
    y=4
    if v in (1,7):
        for side in (-1,1):b.box(side*5,4,z,2,1 if v==1 else 3,d,RUBBER)
        y+=1 if v==1 else 3
    b.box(0,y,z,w,h,d,'green' if v in (0,1,6,7) else 'blue' if v==4 else IRON)
    y+=h
    for s in (-1,1):
        x=s*(w-1)/2
        for k in range(-4,5,2):
            b.box(x,y,z+k,1,3 if v==4 else 1,1,'gold')
    if v==3:
        for s in (-1,1):b.box(s*3,y,z+1,4,2,6,RUBBER)
    else:
        size=7 if v==5 else 5
        b.box(0,y,z+1,size,1 if v==2 else 2,size,ALLOY if v==5 else RUBBER,
              up=['5'*(size-1)+'4','5'+'0'+'4'*(size-3)+'3']+['4'*(size-1)+'3']*(size-3)+['3'*size])
    b.box(0,y,z-4,5,2,2,ALLOY,up='51114 54443')
    if v in (1,6,7):
        b.box(-4,y,z-3,2,1,2,CHALK)
        b.box(-4,y+1,z-3,2,1 if v!=6 else 3,2,'red')
    if v in (0,2,4):b.box(3.5,y,z+3,1,1,2,'green')
    if v==6:b.box(0,y,z+4.5,5,1,1,'gold',up='51515')
