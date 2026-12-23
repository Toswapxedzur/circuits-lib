"""Optional chain-drive study only. Roller pitch and plate form follow
https://www.ustsubaki.com/products/sprockets/ and
https://tsubaki.ca/resources/knowledge-center/sprocket-types/
One narrow row of teeth runs between side plates. The roller centres
stay one 12 px pitch apart. The same seat is used on all three sizes.
"""
from math import cos,sin,pi,floor
import rims
from materials import ALLOY,IRON
from socket_art import seat
from selected import spoke
from centres import web,BRASS
from chain import PITCH,ROLLER,draw as links

BASE='loose'
EYE=(39,25,100)
NAMES=('Plate','Cross','Eight spokes','Inset rim','Diagonal','Four windows','Wide arms','Thin web')

def profile(count):
    assert count in (8,16,24)
    pitch=PITCH/(2*sin(pi/count))
    root=floor((pitch-ROLLER/cos(pi/8))*cos(pi/8))
    chord=pitch*cos(pi/count)
    assert root/cos(pi/8)+ROLLER/cos(pi/8)<pitch
    return root,chord

def draw(b,v,count=8):
    root,chord=profile(count)
    seat(b)
    mat=ALLOY if v in (0,1,3,5,7) else IRON
    lip=2 if v in (0,1,2,4) else 3
    inside=root-lip
    rims.ring(b,root,inside,-2,2,mat,'tread')
    # A short rectangular tip replaces the earlier three stair steps.
    # The gap between either flank and a roller centre is four pixels.
    for i in range(count):
        a=i*8/count
        angle=abs(a-round(a))*pi/4
        low=floor((root-2*sin(angle))/cos(angle)+1e-7)
        high=round(chord)+2
        assert low*cos(angle)>inside-1e-6
        assert PITCH/2-2>ROLLER/cos(pi/8)
        start=len(b.data['quads'])
        b.blade(0,20+low,0,4,high-low,3,mat,0,up='6554 5554 4443',
                south=['6554']+['5443']*(high-low-2)+['4332'])
        for face in b.data['quads'][start:]:
            for p in face['corners']:
                x,y,z=p
                p[:]=rims.pt(a,-x,y-20,z)
    if v in (1,2,4,6):
        start=7 if v==6 else 6
        rims.ring(b,start,3,-2,2,IRON)
        for k in range(int(v==4),8,1 if v==2 else 2):
            spoke(b,k,start,inside,2 if v==2 else 4)
    else:
        web(b,inside,1 if v==7 else 2,'windows' if v==5 else 'disc',
            BRASS if v==7 else IRON if v==3 else ALLOY)

def example(b):
    # The centre link spans the upper tooth. Outside links approach on
    # the same tangent. This illustrates a single pitch, not a closed loop.
    draw(b,1)
    _,rise=profile(8)
    first=len(b.data['elements'])
    face=len(b.data['quads'])
    links(b,0)
    for e in b.data['elements'][first:]:
        for k in ('from','to'):e[k][1]+=rise
    for q in b.data['quads'][face:]:
        for p in q['corners']:p[1]+=rise

def verify_design(assembly):
    for n in (16,24):
        for v in range(8):
            b=assembly('spare_%s_%s'%(n,v))
            draw(b,v,n)
            b.finish()
