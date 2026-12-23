"""Air data probe with separate static and forward-facing pressure ports.
https://files.rclightsystems.com/manuals/RCLSAirspeedManual.pdf#page=3
Exposed nose, collector sleeve, mounting shoe. Supply, airspeed and ground.
"""
from materials import ALLOY,IRON,CHALK,RUBBER
BASE='radio:teal'
EYE=(87,52,79)
NAMES=('Straight tube','Twin tube','Fin mount','Red sleeve','Underslung',
       'Long reach','Short barrel','Twin clamp')


def draw(b,v,reach=18):
    assert reach>=12 and reach%2==0
    z=-4
    y=(8,9,14,8,5,11,9,8)[v]
    n=reach+(0,2,0,0,2,8,-6,4)[v]
    w=9 if v==1 else 7
    if v==4:
        b.box(0,4,z,w,6,6,IRON)
        b.box(0,10,z-4,w,2,14,ALLOY)
    else:
        b.box(0,4,z,11,1,8,IRON)
        if v==7:
            for k in (-2,2):b.box(0,5,z+k,w,y-3,2,ALLOY)
            b.box(0,y,z,w,2,2,RUBBER)
        else:
            b.box(0,5,z,3 if v==2 else w,y-5,4,CHALK if v==2 else IRON)
            b.box(0,y,z,w,4 if v==6 else 3,6,RUBBER)
    # The opening is a dark texel recessed visually inside a bright end.
    for x in (-2,2) if v==1 else (0,):
        m=n-(4 if v==1 and x<0 else 0)
        sleeve=7 if v in (3,6) else 4
        b.box(x,y,z-3-sleeve/2,3,3,sleeve,'red' if v==3 else ALLOY)
        b.box(x,y,z-3-(m+sleeve)/2,2,2,m-sleeve,ALLOY,north='64 20',
              up=['54','54','24']+['54']*(m-sleeve-3))
    if v==2:b.box(0,y+3,z,3,1,4,'red')
