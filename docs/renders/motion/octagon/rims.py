"""Unit-pixel octagonal wheels. Each of the eight flats has a local square grid."""
from math import cos, sin, pi, sqrt, dist, floor
from itertools import groupby
from materials import ALLOY, IRON, ORANGE, RUBBER, CHALK
from generate import assemble, compose

ROAD=('Smooth disc','Cross','Vent slots','Trail','Narrow rim','Eight spokes','Deep dish','Diagonal')
RAIL=('Solid web','Four windows','Eight spokes','Driving pin','Cross','Box rim','Broad spokes','Inset disc')
K=sqrt(2)-1


def pt(k,u,r,z):
    """Local coordinates along the flat, out from the axle and across the tread."""
    x,y=cos(k*pi/4),sin(k*pi/4)
    return [round(x*r-y*u,6),round(20+y*r+x*u,6),z]


def panel(b,pts,material,art,join=False):
    # The engine interpolates across two triangles. Any trapezoidal sprite
    # would stretch its texels, so only a cut end may be nonrectangular.
    w,h=len(art[0]),len(art)
    if join:
        # Fold to the first octant and measure against the 22.5° mitre.
        # Every cut touches the joint and fits in one local grid column.
        xy=[sorted((abs(x),abs(y-20))) for x,y,z in pts]
        assert min(abs(u-K*r) for u,r in xy)<.00001
        assert w==1 and max(dist(a,c) for a in xy for c in xy)<=sqrt(2)+.00001
        if h>1:
            assert abs(dist(pts[0],pts[3])-h)<.00001
            assert abs(dist(pts[1],pts[2])-h)<.00001
    else:
        for i,n in enumerate((w,h,w,h)):
            assert abs(dist(pts[i],pts[(i+1)%4])-n)<.00001
        assert abs(dist(pts[0],pts[2])**2-w*w-h*h)<.0001
    shades=material.split()
    rows=[[compose.rgba(shades[max(0,min(6,v))]) for v in row] for row in art]
    b.quad(pts,assemble.sprite(rows,'quad'))


def wall(b,k,r,z0,z1,mat,style='plain',v=0):
    limit=r*K
    half=floor(limit)
    h=int(abs(z1-z0))
    assert h==abs(z1-z0) and h>0
    light=(2,4,5,5,4,2,1,1)[k]
    def ink(i,j):
        if style=='rubber':
            n=light-1
            if v in (0,6) and j==1: n-=1
            if v in (1,5) and j in (1,h-2): n-=2
            if v==2 and (i+j//2)%5==1: n-=2
            if v in (3,7):
                n+=(1,1,0,-2,-1)[(i+(j>=h//2)*2)%5]
                if j in (h//2-1,h//2): n-=2
            if v in (4,6) and j==h//2: n-=2
            if i in (1,2) and k in (1,2,3) and j<h//2: n+=1
        elif style=='tread':
            n=light+int(j==h-1)-int(j==0)
            if k in (1,3) and i in (1,2): n+=1
        elif z1<z0: n=1
        else: n=light
        return n
    for l,u,start in ((-half,half,-half),(-limit,-half,-half-1),(half,limit,half)):
        pts=[pt(k,i,r,z) for i,z in ((l,z0),(u,z0),(u,z1),(l,z1))]
        width=2*half if l==-half else 1
        panel(b,pts,mat,[[ink(i,j) for i in range(start,start+width)] for j in range(h)],width==1)


def band(b,k,r,z,front,mat,ink):
    """One row of whole pixels and the actual cut pixels at the two mitres."""
    low,high=K*(r-1),K*r
    half=floor(low)
    def emit(coords,row,join):
        if not front and len(coords)==3:
            coords.reverse()
        elif not front:
            coords=[coords[1],coords[0],coords[3],coords[2]]
            row=row[::-1]
        if len(coords)==3: coords.insert(2,coords[1])
        panel(b,[pt(k,u,d,z) for u,d in coords],mat,[row],join)
    emit([(-half,r),(half,r),(half,r-1),(-half,r-1)],[ink(i) for i in range(-half,half)],False)
    for sign in (1,-1):
        def cut(points,i):
            if sign<0:
                points=[(-u,d) for u,d in reversed(points)]
            # Fan triangles use one colour. Duplicate the opposite corner to
            # keep the UV origin and its two normal vectors non-degenerate.
            emit(points,[ink(i if sign>0 else -1-i)],True)
        if high<=half+1:
            cut([(half,r),(high,r),(low,r-1),(half,r-1)],half)
        else:
            # The join crosses a column boundary within this one-pixel row.
            end=half+1
            mid=end/K
            cut([(half,r),(end,r),(end,mid),(half,mid)],half)
            cut([(half,mid),(end,mid),(low,r-1),(half,r-1)],half)
            cut([(end,r),(high,r),(end,mid)],end)


def ring(b,outer,inner,rear,front,mat,style='plain',v=0,skin=True,lining=True):
    for k in range(8):
        if skin: wall(b,k,outer,rear,front,mat,style,v)
        if lining: wall(b,k,inner,front,rear,mat)
        base=(2,3,4,5,4,3,2,2)[k]
        for r in range(outer,inner,-1):
            j=outer-r
            def ink(i):
                if style=='rubber':
                    a=base-1-int(r==inner+1)
                    if v in (3,7) and j==0 and i in (-4,0,1): a-=1
                    if v==2 and j==1: a+=1
                    if v==6 and j==2: a+=2
                    if j==0 and ((k==2 and i>=1) or (k==3 and i<=-2)): a+=1
                    if j==1 and i in (-3,-2) and k in (0,3,7): a+=1
                elif style=='tread':
                    a=base+1-j
                    if k in (1,5) and -3<=i<=-1: a+=1
                    if k in (0,3,6) and i in (1,2): a-=1
                elif style=='flange': a=base-int(j!=0)
                else: a=base+int(i in (-2,-1,0))
                return a
            for z in (front,rear):
                band(b,k,r,z,z==front,mat,ink)


def seat(b):
    for s in (-1,1):
        b.box(0,16 if s<0 else 23,0,8,1,5,ORANGE,south='43333221' if s<0 else '65554443')
        b.box(3.5*s,17,0,1,6,5,ORANGE,south='5 4 4 4 3 3' if s<0 else '3 3 3 2 2 2')


def web(b,radius,depth,mode,mat):
    """The disc and spokes occupy the same Cartesian grid as the square seat.
    The lip hides the tips of the edge cells where they enter an angled flat.
    """
    def filled(i,j):
        x,y=abs(i+.5)-.5,abs(j+.5)-.5
        a,t=max(x,y),min(x,y)
        if a<4 or a+t>=radius*sqrt(2): return False
        if mode=='cross': return t<1
        if mode=='x': return a-t<=1
        if mode=='broad': return t<2 or a-t<=1
        if mode=='windows': return not (t<2 and 5<=a<=7)
        if mode=='slots': return not (t==1 and 5<=a<=6)
        if mode=='driver' and y>=5 and j>0: return x<4
        if mode in ('driver','spokes'): return t<1 or a-t<=1
        return True

    def colour(i,j):
        x,y=i+.5,j+.5
        a,t=max(abs(x),abs(y)),min(abs(x),abs(y))
        value=3+int(y>x)+int(y-x>=7)-int(y-x<=-5)
        if mode in ('disc','slots','inset','windows'):
            if a==4.5 and t<4: value-=1
            if a+t>=radius*sqrt(2)-1 or a==radius-.5: value-=1
            if -2<x+y/2<=0: value+=1
            if mode=='inset' and (a==6.5 or (a==5.5 and t>=4)): value+=2
            if mode=='windows' and a==5.5 and t==2.5: value+=1
        else:
            if t==.5 and (x==-.5 or y==.5): value+=1
            if a-t==1: value-=1
        if mat==IRON: value+=1
        return str(max(1,min(6,value)))

    def spans(j):
        rows=[]
        for keep,run in groupby(range(-radius,radius),lambda i:filled(i,j)):
            if keep:
                strip=list(run)
                rows.append((strip[0],strip[-1]+1))
        return tuple(rows)

    for row,group in groupby(range(-radius,radius),spans):
        ys=list(group)
        for start,end in row:
            art=[''.join(colour(i,j) for i in range(start,end)) for j in reversed(ys)]
            b.box((start+end)/2,20+ys[0],0,end-start,len(ys),depth,mat,
                  south=art,north=[r[::-1] for r in art])


def draw(b,v,train):
    seat(b)
    if train:
        ring(b,14,12,-4.5,-2.5,IRON,'flange',lining=False)
        ring(b,12,10,-4.5,2.5,ALLOY,'tread',skin=False,lining=False)
        for k in range(8): wall(b,k,12,-2.5,2.5,ALLOY,'tread')
        mat=(IRON,ALLOY,IRON,IRON,ALLOY,ALLOY,IRON,ALLOY)[v]
        lip=3.5 if v==5 else (2.5 if v==3 else 1.5)
        ring(b,10,9,-2.5,lip,mat,skin=False)
        for k in range(8):
            wall(b,k,10,-2.5,-4.5,ALLOY)
            if lip!=2.5: wall(b,k,10,2.5,lip,ALLOY)
        mode=('disc','windows','spokes','driver','cross','x','broad','inset')[v]
        tone=(ALLOY,IRON,ALLOY,ALLOY,IRON,ALLOY,IRON,IRON)[v]
        web(b,9,3 if v in (3,5) else 1,mode,tone)
        if v==3:
            b.box(0,12,4.5,2,2,6,ALLOY,south='66 54',up=['65']*6)
    else:
        inner=(8,9,9,8,10,9,8,9)[v]
        depth=(3.5,4.5,3.5,5.5,2.5,4.5,4.5,5.5)[v]
        ring(b,12,inner,-depth,depth,RUBBER,'rubber',v,lining=False)
        lip=(CHALK,ALLOY,IRON,IRON,CHALK,ALLOY,ALLOY,CHALK)[v]
        edge=1.5 if v==4 else 2.5
        ring(b,inner,inner-1,-edge,edge,lip,skin=False)
        for k in range(8):
            wall(b,k,inner,depth,edge,RUBBER)
            wall(b,k,inner,-edge,-depth,RUBBER)
        mode=('disc','cross','slots','broad','disc','spokes','inset','x')[v]
        tone=(CHALK,ALLOY,CHALK,IRON,IRON,CHALK,IRON,CHALK)[v]
        web(b,inner-1,1 if v in (4,6) else 3,mode,tone)
