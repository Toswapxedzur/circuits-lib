"""Aerials and shield cans for a packet radio. Four terminals for supply and serial data.
https://learn.adafruit.com/feather-rp2040-rfm69/antenna-options
"""
from materials import ALLOY,IRON,RUBBER,CHALK
BASE='corners:violet'
EYE=(49,67,100)
NAMES=('Whip','Corner whip','Twin aerial','Copper trace','Right angle',
       'Ceramic bar','Short stub','Flat paddle')


def draw(b,v):
    w,d=(13,17) if v in (2,3,5) else (11,15)
    b.box(0,4,0,w,1,d,'green' if v in (1,3,4,7) else IRON)
    b.box(0,5,2,9,2,8,ALLOY,up=['655555544']+['544444443']*6+['433333332'])
    for side in (-1,1):
        for k in range(-1,6,2):b.box(side*5,5,k,1,1,1,'gold')
    if v==3:
        b.box(0,5,-5,11,2,5,IRON,up=(['ggg3ggg3ggg','g3g3g3g3g3g','g3g3g3g3g3g',
                                       'g3ggg3ggg3g','g3333333333'],{'g':'F5C771'}))
    elif v==5:
        b.box(0,5,-5,11,4,3,CHALK,up=['45555555554','34444444443','23333333332'])
    else:
        for x in (-4,4) if v==2 else (-3,) if v==1 else (0,):
            b.box(x,5,-5,3,3,3,'gold')
            height=(16,12,10,0,5,0,6,11)[v]
            width=(2,1,1,0,2,0,3,5)[v]
            b.box(x,8,-5,width,height,2 if v!=1 else 1,RUBBER)
            if v==4:b.box(x,13,-11,2,2,14,RUBBER)
            else:b.box(x,8+height,-5,width,1,2 if v!=1 else 1,IRON)
