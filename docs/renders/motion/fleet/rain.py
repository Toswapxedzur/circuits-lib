"""Collector funnel above a tipping bucket housing.
https://help.campbellsci.com/sunsentry-install/shared/rain-gag-installation.htm
Supply, pulse, return.
"""
from materials import CHALK,RUBBER,IRON,ALLOY
BASE='radio:teal'
EYE=(39,82,108)
NAMES=('Deep funnel','Pale rim','Raised cup','Wide mouth','Twin drains','Low tray',
       'Steel collar','Side spout')


def rim(b,y,z,w,d,h,m):
    for s in (-1,1):
        b.box(0,y,z+s*(d-1)/2,w,h,1,m)
        b.box(s*(w-1)/2,y,z,1,h,d-2,m)


def draw(b,v):
    z=-4
    w,d,h=((11,11,7),(13,11,8),(11,11,12),(17,11,6),(15,11,7),(17,10,4),
           (13,12,10),(11,11,8))[v]
    mat=(CHALK,IRON,ALLOY,RUBBER,CHALK,IRON,ALLOY,CHALK)[v]
    ticks=['6'*(w-4)]+[('0'*(3 if i%4==0 else 2)+'4'*(w-4))[:w-4] if i%2==0
                            else '4'*(w-4) for i in range(1,h)]
    b.box(0,4,z,w-4,h,d-4,mat,south=ticks)
    top=4+h
    if v in (4,7):
        for s in (-1,1) if v==4 else (1,):
            b.box(s*w/2,5,z,4,2,3,IRON)
    b.box(0,top,z,w-2,1,d-2,IRON,
          up=['4'*(w-2) if i!=d//2-1 else '4'*((w-5)//2)+'000'+'4'*((w-5)//2) for i in range(d-2)])
    rim(b,top+1,z,w-2,d-2,1,ALLOY)
    rim(b,top+1,z,w,d,2 if v in (3,5) else 4,CHALK if v in (1,3,7) else IRON)
    if v in (0,1,2,3,5,6):
        rim(b,top+1,z,w-4,d-4,1,IRON)
        rim(b,top+1,z,w-6,d-6,1,RUBBER)
    if v==6:rim(b,top+5,z,w,d,1,ALLOY)
    if v==4:b.box(0,top+1,z,1,2,d-4,IRON)
