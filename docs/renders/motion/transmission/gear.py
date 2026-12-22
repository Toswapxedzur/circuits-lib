"""Octagonal spur gears. Tooth faces use full pixels on the local grid of each flat."""
import rims, centres
from materials import IRON, ALLOY, CHALK
from socket_art import seat

BRASS='563317 875325 B98036 D9A448 EEC464 F5D888 FFE7A1'
NAMES=('Steel disc','Nylon cross','Brass windows','Diagonal web') + centres.NAMES
MATERIALS=(ALLOY,CHALK,BRASS,IRON)+centres.MATERIALS


def root(size):
    return 11*size-1


def tooth(b,i,mat,depth,size,*,start=None):
    k=round(i/size)%8
    low,high=root(size) if start is None else start,12*size+1
    height=high-low
    light=(3,5,5,5,4,2,1,2)[k]
    back,front=-depth/2,depth/2
    def face(corners,rows):
        rims.panel(b,[rims.pt(i/size,*c) for c in corners],mat,rows)
    # Tip and the two working flanks. The root sits on the rim.
    face([(-2,high,back),(2,high,back),(2,high,front),(-2,high,front)],
         [[light,light+1,light,light-int(j==0)] for j in range(depth)])
    for s in (-1,1):
        a,c=(low,high) if s<0 else (high,low)
        level=(2,4,5,5,4,2,1,1)[(k+s*2)%8]
        side=[level-1]+[level]*(height-1)
        face([(2*s,a,back),(2*s,c,back),(2*s,c,front),(2*s,a,front)],
             [side if s<0 else side[::-1]]*depth)
    for z,sign in ((front,1),(back,-1)):
        u=2*sign
        face([(-u,high,z),(u,high,z),(u,low,z),(-u,low,z)],
             [[light+1]*4]+[[light,light,light,light-1]]*(height-2)+[[light-1]*4])


def draw(b,v,size=1):
    assert size in (1,2,3)
    seat(b)
    mat=MATERIALS[v]
    depth=(5,5,3,7,5,5,5,5)[v]
    radius=root(size)
    # The extra teeth enter an octagonal corner at an angle. Bring the
    # rim forward by one texel on each face to cover those buried roots.
    lip=depth/2+int(size>1)
    rims.ring(b,radius,radius-2,-lip,lip,mat,'flange')
    for i in range(8*size):
        tooth(b,i,mat,depth,size)
    if v<4:
        mode=('disc','cross','windows','x')[v]
        centres.web(b,radius-2,(3,3,1,3)[v],mode,(IRON,CHALK,BRASS,ALLOY)[v])
    else:
        centres.draw(b,v-4,radius-2)
