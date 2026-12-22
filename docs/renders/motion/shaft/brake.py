"""Opposed brake pads. The caliper stays on its strip while the disc turns."""
from math import cos,pi,sqrt
import rims
from materials import ALLOY,IRON,ORANGE,RUBBER
from socket_art import seat

NAMES=('Cast block','Twin pistons','Open coil','Narrow jaw',
       'Bridge','Side lugs','Twin coils','Low saddle')
OXIDE='541B1D 76232A 9E3031 BF3933 DA4838 EE6350 FF9B6C'
BRASS='533321 744421 9F6929 BE8C40 D9AB5D F4CB7C FFE6A5'
# Caliper width, actuator finish and material beneath the track.
TYPES=((10,OXIDE,IRON),(12,IRON,ALLOY),(8,IRON,IRON),(6,ALLOY,IRON),
       (12,OXIDE,RUBBER),(10,IRON,IRON),(14,IRON,ALLOY),(14,ALLOY,IRON))


def rotor(b,v):
    # Work around the wheel library's origin. Fit this disc four pixels lower
    # in the assembly so the spindle aligns with bearing C.
    seat(b)
    web=TYPES[v][2]
    mode='cross' if v in (2,4,7) else 'disc'
    rims.web(b,6,1,mode,web)
    rims.ring(b,9,6,-1,1,ALLOY if v!=3 else IRON,'flange')
    if v in (1,3,5,6):
        for s in (-1,1):
            metal=BRASS if v==5 else IRON
            for t in (-1,1):
                b.box(4.5*t,19,s,1,2,1,metal,south='5 2')
                b.box(0,15 if t<0 else 24,s,2,1,1,metal,south='53')


def holder(b,v):
    w,paint,_=TYPES[v]
    # The tie under the disc sits below all eight corners. Openings for the
    # moving pads begin 2 px from the centre plane on either side.
    assert 16-9/cos(pi/8)>6
    assert 16-4*sqrt(2)>10
    b.box(0,4,0,w+2,2,9,IRON if v in (1,4,6) else ORANGE)
    for s in (-1,1):
        b.box(0,6,s*3.5,w,2,3,paint)
        b.box(0,6,s*5.5,w,4 if v==7 else 5,1,paint)
        for t in (-1,1):
            b.box(t*(w/2-1),8,4*s,2,2 if v==7 else 3,2,paint)
        if v==0:
            b.box(0,11,4.5*s,6,1,3,OXIDE)
            b.box(0,7,6.5*s,8,3,1,OXIDE,south='65555543 54444432 32222221')
            for t in (-1,1): b.box(3*t,8,7.5*s,2,2,1,ALLOY,south='65 32')
        elif v==1:
            for t in (-1,1):
                b.box(3*t,7,7*s,4,4,2,ALLOY)
                b.box(3*t,8,8.5*s,2,2,1,IRON,south='53 21')
        elif v in (2,6):
            # Copper turns run across the pole. Both caps stay below the shaft.
            for x in ([0] if v==2 else [-3,3]):
                width=6 if v==2 else 4
                b.coil(x,6,s*8,width,5,4,axis='z',tone='copper' if v==2 else 'amber')
                b.box(x,6,10.5*s,width,5,1,IRON)
                b.box(x,7,11.5*s,2,2,1,ALLOY,south='65 32')
        elif v==3:
            b.box(0,6,7*s,4,6,2,IRON)
            b.box(0,7,8.5*s,2,4,1,BRASS,south='65 54 43 32')
        elif v==4:
            b.box(0,11,s*4.5,12,1,3,OXIDE)
            for t in (-1,1):
                b.box(t*5,7,s*7,2,5,2,OXIDE)
                b.box(t*5,10,s*8.5,2,2,1,ALLOY,south='65 32')
            b.box(0,8,6.5*s,8,2,1,RUBBER)
        elif v==5:
            for t in (-1,1):
                b.box(6*t,6,4*s,2,3,4,BRASS)
                b.box(6*t,9,4*s,2,1,2,ALLOY,up='65 32')
            b.box(0,7,6.5*s,6,3,1,ALLOY)
        elif v==7:
            b.box(0,6,7*s,10,3,2,RUBBER)
            b.box(0,7,8.5*s,8,1,1,ALLOY,south='65554443')
            for t in (-1,1):
                b.box(t*6,7,6.5*s,2,2,1,IRON,south='54 31')


def pad(b,v,s):
    # Travel is one pixel. Each pad stays within the outer flats and
    # overlaps the friction track at every angle.
    w=min(TYPES[v][0]-4,6)
    assert (8**2+(w/2)**2)**.5<9
    b.box(0,8,s*2.5,w,2,1,RUBBER)
    b.box(0,8,s*4,w,2,2,BRASS if v in (1,4,7) else ALLOY)
