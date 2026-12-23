"""Square insert through the rotor, based on the REV Through Bore Encoder.
https://docs.revrobotics.com/rev-crossover-products/sensors
Power, return and quadrature A/B. Shaft centre at y=20.
"""
from materials import ALLOY,IRON,RUBBER,CHALK
BASE='corners:teal'
EYE=(50,52,115)
NAMES=('Index cap','Aluminium case','Twin feet','Side reader','Tall tab','Open wheel',
       'Rear board','Low collar')


def rim(b,w,y,z,d,mat,hole):
    t=(w-hole)//2
    for s in (-1,1):
        b.box(0,y+s*(hole+t)/2-t/2,z,w,t,d,mat)
        b.box(s*(hole+t)/2,y-hole/2,z,t,hole,d,mat)


def draw(b,v):
    w=(12,14,12,10,12,10,14,12)[v]
    d=(6,7,6,7,5,4,3,9)[v]
    bottom=20-w//2
    b.box(0,4,0,14,2,d+3,IRON)
    if v in (2,5):
        for s in (-1,1):b.box(s*4,6,0,3,bottom-6,d,ALLOY)
    else:
        b.box(0,6,0,(8,12,8,8,6,8,14,10)[v],bottom-6,d,
              'green' if v==6 else IRON)
    shell=(RUBBER,ALLOY,IRON,IRON,RUBBER,ALLOY,'green',RUBBER)[v]
    rim(b,w,20,0,d,shell,8)
    rim(b,8,20,.5,d+1,ALLOY if v!=1 else IRON,4)
    if v in (0,2,4,5,6):
        rim(b,10,20,d/2+1.5,1,RUBBER if v!=5 else IRON,6)
        for i in (-4,0,4):
            for s in (-1,1):b.box(i,19.5+s*4,d/2+2.5,1,1,1,CHALK)
    if v==0:b.box(0,26,0,6,2,d,'teal')
    if v==1:
        for s in (-1,1):
            for k in (-1,1):b.box(s*5,19.5+5*k,d/2+.5,1,1,1,RUBBER)
    if v==3:b.box(-6,16,0,2,8,d+2,'teal')
    if v==4:b.box(0,26,0,4,5,d,ALLOY)
    if v==5:b.box(0,10,2.5,5,4,3,RUBBER)
    if v==6:
        for s in (-1,1):b.box(s*4,8,2.5,4,3,2,RUBBER)
    if v==7:rim(b,10,20,d/2+2,2,ALLOY,4)
