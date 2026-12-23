"""Strain gauge on a bar, fixed at one end. Includes signal conditioning.
https://www.sparkfun.com/sensors/weight/load-cells.html
"""
from materials import ALLOY,CHALK,IRON,RUBBER
BASE='radio:teal'
EYE=(34,60,105)
NAMES=('Straight bar','Load plate','Twin bars','Scale pan','Centre slot',
       'Load pin','Wide beam','Bridge')


def draw(b,v):
    z=-4
    length=(22,22,21,20,24,23,22,24)[v]
    start=-length/2
    depth=(5,5,3,6,6,5,9,5)[v]
    b.box(start+2.5,4,z,5,3,9,IRON)
    if v==7:b.box(-start-2.5,4,z,5,3,9,IRON)
    for a in (-3,3) if v==2 else (0,):
        if v in (0,4,5,7):
            for y in (7,11):b.box(0,y,z+a,length,1,depth,ALLOY)
            for s in (-1,1):
                w=length//2-(4 if v==4 else 3)
                b.box(s*(length-w)/2,8,z+a,w,3,depth,ALLOY)
            if v==4:b.box(0,8,z+a,2,3,depth,ALLOY)
        else:b.box(0,7,z+a,length,5,depth,ALLOY)
        if v!=7:b.box(-2,12,z+a,4,1,depth,RUBBER)
    x=0 if v==7 else -start-2.5
    b.box(x,12,z,4,2,8 if v==2 else 4,IRON)
    width=(5,9,7,17,5,3,10,8)[v]
    b.box(x,14,z,width,4 if v==5 else 1,3 if v==5 else 9 if v in (1,2,3,6,7) else 5,
          CHALK if v in (1,3) else ALLOY)
    if v==3:
        for s in (-1,1):b.box(x,15,z+4*s,17,2,1,IRON)
