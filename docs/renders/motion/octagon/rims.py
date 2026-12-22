"""Original eight-flat wheels. One unit is one model pixel."""
from math import cos, sin, pi, sqrt
from materials import ALLOY, IRON, ORANGE, RUBBER, CHALK
from generate import assemble, compose

ROAD=('Smooth disc','Cross','Sixteen slots','Trail','Narrow rim','Eight spokes','Deep dish','Diagonal')
RAIL=('Solid web','Four windows','Eight spokes','Driving pin','Cross','Box rim','Broad spokes','Inset disc')
K=sqrt(2)-1
# In a facet, u is distance along the face in half-edge lengths.
def pt(k,u,r,z,square=False):
    x,y=cos(k*pi/4),sin(k*pi/4)
    x,y=x-K*u*y,y+K*u*x
    if square: r/=max(abs(x),abs(y))
    return [round(x*r,6),round(20+y*r,6),z]


def panel(b,pts,material,art):
    shades=material.split()
    rows=[[compose.rgba(shades[int(v)]) for v in row] for row in art]
    b.quad(pts,assemble.sprite(rows,'quad'))


def solid(b,pts,material,tone):
    panel(b,pts,material,[[max(0,min(tone,6))]])


def wall(b,k,r,z0,z1,mat,style='plain',v=0):
    # Outer surface of one of the eight flats. Negative depth faces inward.
    pts=[pt(k,u,r,z) for u,z in ((-1,z0),(1,z0),(1,z1),(-1,z1))]
    w,h=round(2*r*K),max(1,round(abs(z1-z0)))
    light=(2,4,5,5,4,2,1,1)[k]
    def pixel(i,j):
        if style=='rubber':
            n=light-1
            if v in (0,6) and j==1: n-=1
            if v in (1,5) and j in (1,h-2): n-=2
            if v==2 and (i+j//2)%5==1: n-=2
            if v in (3,7):
                gap=(i+(j>=h//2)*2)%5
                n+= (1,1,0,-2,-1)[gap]
                if j in (h//2-1,h//2): n-=2
            if v in (4,6) and j==h//2: n-=2
            if i==0 and k in (1,2,3): n+=1
        elif style=='tread':
            n=light+int(j==h-1)-int(j==0)
            if k in (1,3) and i in (1,2): n+=1
        elif z1<z0: n=1
        else: n=light
        return max(0,min(n,6))
    panel(b,pts,mat,[[pixel(i,j) for i in range(w)] for j in range(h)])


def ring(b,outer,inner,rear,front,mat,style='plain',v=0,skin=True,lining=True):
    """Extrude the annulus without overlapping the adjacent rim surfaces."""
    for k in range(8):
        if skin: wall(b,k,outer,rear,front,mat,style,v)
        if lining: wall(b,k,inner,front,rear,mat)
        for z in (front,rear):
            pts=[pt(k,u,r,z) for u,r in ((-1,outer),(1,outer),(1,inner),(-1,inner))]
            if z==rear: pts.reverse()
            t=(2,3,4,5,4,3,2,2)[k]
            n=round(outer-inner)
            w=round((outer+inner)*K)
            def ink(i,j):
                if style=='rubber':
                    a=t-1-int(j==n-1)
                    if v in (3,7) and j==0 and i%4==0: a-=1
                    if v==2 and j==1: a+=1
                    if v==6 and j==2: a+=2
                    if j==0 and ((k==2 and i<3) or (k==3 and i>=3)): a+=1
                    if j==1 and i<2 and k in (0,3,7): a+=1
                elif style=='tread':
                    a=t+1-int(j==n-1)
                    if k in (1,5) and i<3: a+=1
                    if k in (0,3,6) and j==0 and i in (1,2,3): a-=1
                elif style=='flange': a=t-int(j!=0)
                else: a=t+int(j==0)
                return max(0,min(6,a))
            panel(b,pts,mat,[[ink(i,j) for i in range(w)] for j in range(n)])


def seat(b):
    # 6 × 6 hole through a 5-deep square socket.
    for s in (-1,1):
        b.box(0,16 if s<0 else 23,0,8,1,5,ORANGE,south='43333221' if s<0 else '65554443')
        b.box(3.5*s,17,0,1,6,5,ORANGE,south='5 4 4 4 3 3' if s<0 else '3 3 3 2 2 2')


def web(b,radius,depth,mode,mat):
    # Split the inner contour at every square corner. The outer coordinates
    # match the inside of the octagonal rim even for open spoke patterns.
    for k in range(8):
        span={'disc':1,'cross':.32,'x':.31,'spokes':.24,'broad':.48,'slots':.17,
              'windows':.69,'driver':.25}[mode]
        if mode=='cross' and k%2: continue
        if mode=='x' and k%2==0: continue
        if mode=='windows' and k%2==0: continue
        if mode=='driver' and k in (2,6): span=.87 if k==2 else .55
        pieces=[(-span,span)]
        if mode=='slots': pieces=[(-.70,-.39),(.39,.70)]
        for low,high in pieces:
            cuts=[low,0,high] if low<0<high else [low,high]
            def at(u,z,inner): return pt(k,u,4 if inner else radius,z,inner)
            top=(2,3,4,4,3,3,2,2)[k]
            for a,c in zip(cuts,cuts[1:]):
                for z in (-depth,depth):
                    corners=[at(a,z,False),at(c,z,False),at(c,z,True),at(a,z,True)]
                    if z<0: corners.reverse()
                    if mode=='disc':
                        panel(b,corners,mat,[[top-1],[top],[top],[top+1]])
                    else:
                        tone=top+int(mode=='spokes') if mat!=IRON else max(4,top+1)
                        panel(b,corners,mat,[[tone-1],[tone],[tone],[min(6,tone+1)]])
            if span!=1:
                for u in (low,high):
                    edge=[at(u,-depth,True),at(u,-depth,False),at(u,depth,False),at(u,depth,True)]
                    if u==high: edge.reverse()
                    solid(b,edge,mat,top-1)


def draw(b,v,train):
    seat(b)
    if train:
        # Inboard flange is continuous and two pixels proud of the tread.
        ring(b,14,12,-4.5,-2.5,IRON,'flange',lining=False)
        ring(b,12,10,-4.5,2.5,ALLOY,'tread',skin=False,lining=False)
        for k in range(8): wall(b,k,12,-2.5,2.5,ALLOY,'tread')
        mat=(IRON,ALLOY,IRON,IRON,ALLOY,ALLOY,IRON,ALLOY)[v]
        ring(b,10,9,-2.5,3 if v==5 else 2,mat,skin=False)
        for k in range(8):
            wall(b,k,10,-2.5,-4.5,ALLOY)
            wall(b,k,10,2.5,3 if v==5 else 2,ALLOY)
        mode=('disc','windows','spokes','driver','cross','x','broad','disc')[v]
        tone=(ALLOY,IRON,ALLOY,ALLOY,IRON,ALLOY,IRON,IRON)[v]
        web(b,9,(.5,1,1,1,1.5,1.5,1,.5)[v],mode,tone)
        if v==3:
            b.box(0,12,4,2,2,6,ALLOY,south='66 54',up=['65']*6)
        if v==7: ring(b,8,7,.5,1.5,ALLOY)
    else:
        inner=(8,9,9,8,10,9,8,9)[v]
        depth=(3.5,4,3.5,5.5,2.5,4,4.5,5)[v]
        ring(b,12,inner,-depth,depth,RUBBER,'rubber',v,lining=False)
        lip=(CHALK,ALLOY,IRON,IRON,CHALK,ALLOY,ALLOY,CHALK)[v]
        ring(b,inner,inner-1,-2,2,lip,skin=False)
        for k in range(8):
            wall(b,k,inner,depth,2,RUBBER)
            wall(b,k,inner,-2,-depth,RUBBER)
        mode=('disc','cross','slots','broad','disc','spokes','disc','x')[v]
        tone=(CHALK,ALLOY,CHALK,IRON,IRON,CHALK,IRON,CHALK)[v]
        web(b,inner-1,(1,1.5,1,1.5,.5,1,.5,1.5)[v],mode,tone)
