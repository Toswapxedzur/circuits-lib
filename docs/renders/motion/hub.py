"""Keyed wheel adaptors viewed from outside the wheel (+Z)."""
from materials import ORANGE, ALLOY, IRON

NAMES=('Press fit','Four bolts','Twin ears','Split clamp')


def draw(b,v):
    # Square spigot matches the full five-pixel wheel seat. The faceplate
    # drives the shaft through its tighter 3 × 3 socket.
    for sign in (-1,1):
        b.box(0,17 if sign<0 else 22,0,6,1,5,ALLOY,up='655543 554433 444433 444433 333322')
        b.box(2.5*sign,18,0,1,4,5,ALLOY)
    def cap(x,y,w,h,material=ORANGE,**art):
        b.box(x,20+y,3.5,w,h,2,material,**art)
    if v==0:
        for s in (-1,1):
            cap(s*3,-1.5,3,3,south='544 433 432')
        cap(0,1.5,7,2,south='5554443 5444332')
        cap(0,3.5,3,1,south='655')
        cap(0,-3.5,7,2,south='4433322 3332221')
        cap(0,-4.5,3,1,south='211')
    elif v==1:
        cap(0,1.5,9,3,south='655554443 554443333 444333322')
        cap(0,-4.5,9,3,south='444333322 333333222 322222211')
        for s in (-1,1):
            cap(s*3,-1.5,3,3)
            for j in (-1,1):
                b.box(s*3,20+j*3-1,5,2,2,1,IRON,south='65 31')
    elif v==2:
        for s in (-1,1):
            cap(s*2,-1.5,1,3,ALLOY)
            cap(s*5,-1.5,1,3)
            cap(s*3.5,1.5,4,1)
            cap(s*3.5,-2.5,4,1)
        cap(0,1.5,3,1,ALLOY)
        cap(0,-2.5,3,1,ALLOY)
        for side in (-1,1):
            cap(0,2.5 if side>0 else -4.5,7,2)
    else:
        for s in (-1,1):
            cap(s*3,-1.5,3,3)
            cap(s*2.5,1.5,4,3)
        cap(0,-4.5,9,3)
        # Visible threaded bridge across the split, with a side bolt head.
        b.box(0,22.5,3.5,1,1,1,ALLOY)
        b.box(5,22,3.5,1,2,2,IRON,east='64 32')
