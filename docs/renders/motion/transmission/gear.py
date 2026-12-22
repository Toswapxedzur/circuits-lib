"""Eight stub teeth. Tooth faces use full pixels on the local grid of each flat."""
import rims, centres
from materials import IRON, ALLOY, CHALK
from socket_art import seat

BRASS='563317 875325 B98036 D9A448 EEC464 F5D888 FFE7A1'
NAMES=('Steel disc','Nylon cross','Brass windows','Diagonal web') + centres.NAMES
MATERIALS=(ALLOY,CHALK,BRASS,IRON)+centres.MATERIALS


def tooth(b,k,mat,depth):
    light=(3,5,5,5,4,2,1,2)[k]
    back,front=-depth/2,depth/2
    def face(corners,rows):
        rims.panel(b,[rims.pt(k,*c) for c in corners],mat,rows)
    # Tip and the two working flanks. The root sits on the rim.
    face([(-2,13,back),(2,13,back),(2,13,front),(-2,13,front)],
         [[light,light+1,light,light-int(j==0)] for j in range(depth)])
    for s in (-1,1):
        a,c=(10,13) if s<0 else (13,10)
        level=(2,4,5,5,4,2,1,1)[(k+s*2)%8]
        face([(2*s,a,back),(2*s,c,back),(2*s,c,front),(2*s,a,front)],
             [[level-1,level,level] if s<0 else [level,level,level-1]]*depth)
    for z,sign in ((front,1),(back,-1)):
        u=2*sign
        face([(-u,13,z),(u,13,z),(u,10,z),(-u,10,z)],
             [[light+1]*4,[light,light,light,light-1],[light-1]*4])


def draw(b,v):
    seat(b)
    mat=MATERIALS[v]
    depth=(5,5,3,7,5,5,5,5)[v]
    rims.ring(b,10,8,-depth/2,depth/2,mat,'flange')
    for k in range(8):
        tooth(b,k,mat,depth)
    if v<4:
        mode=('disc','cross','windows','x')[v]
        rims.web(b,8,(3,3,1,3)[v],mode,(IRON,CHALK,BRASS,ALLOY)[v])
    else:
        centres.draw(b,v-4)
