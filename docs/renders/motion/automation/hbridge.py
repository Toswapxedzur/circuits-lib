"""Motor driver, inspired by the single chip and side pins on
https://www.pololu.com/product/4036
Five snaps for power and return, one signed command, two motor leads.
"""
from materials import ALLOY,IRON,RUBBER
BASE='panel:violet'
EYE=(55,84,102)
NAMES=('Fin stack','Flat chip','Twin bridge','Cross fins','Copper plate',
       'Split sink','Upright tab','Low profile')

def draw(b,v):
    z=-4
    w,d=((13,11),(11,9),(15,11),(13,11),(11,11),(15,11),(11,10),(15,9))[v]
    b.box(0,4,z,w,1,d,'green' if v in (1,2,4) else 'black')
    for s in (-1,1):
        for j in (-3,-1,1,3):
            b.box(s*(w-2)/2,5,z+j,2,1,1,ALLOY)
    if v in (2,5):
        for s in (-1,1):
            b.box(s*3,5,z,5,2,8,RUBBER)
            if v==5:
                for i in (-1,1):b.box(3*s+i,7,z,1,3,8,ALLOY)
            else:b.box(3*s,7,z,3,1,5,'copper')
    elif v==6:
        b.box(0,5,z+1,7,4,4,RUBBER)
        b.box(0,5,z-2,7,9,2,ALLOY,south='6555544 5444443 5430343 5444443 4444443 4333333 4333333 4333333 3222222')
    else:
        b.box(0,5,z,w-4,2,7,RUBBER)
        if v==1:
            b.box(0,7,z,5,1,5,IRON,up='55554 50443 54443 54443 43332')
        elif v==4:
            b.box(0,7,z,7,1,8,'copper')
            b.box(0,8,z,5,1,4,ALLOY)
        else:
            mat=IRON if v==3 else ALLOY
            b.box(0,7,z,w-4,1,8,mat)
            if v==3:
                for j in (-3,-1,1,3):b.box(0,8,z+j,9,3,1,mat)
            else:
                for j in range(-4,5,2):b.box(j,8,z,1,2 if v==7 else 5,8,mat)
