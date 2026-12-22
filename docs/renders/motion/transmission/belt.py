"""Belt paths follow the convex hull of two synchronous octagonal drums."""
from math import cos,sin,pi,hypot,dist,floor,ceil,sqrt
from materials import IRON
from generate import compose,assemble

NAMES=('Flat rubber','Leather strap','Twin bands','Notched back',
       'Three ribs','Cleats','Woven edge','Grip pads')
# Warm graphite keeps the edge distinct from the blue slate behind the drive.
RUBBER='090C12 10141A 191E26 252A34 3D444F 59636D 9DAEBE'
LEATHER='44221D 683325 8D482C AD6039 C57D49 DEA263 F1C78A'
FABRIC='22272F 393C40 52534F 777663 999981 C2C3A8 E8E7CD'
PITCH=36
R=10


def hull(angle,radius=R,pitch=PITCH):
    # A supporting straight run moves to the next vertex as the drums turn.
    points=[]
    for x in (-pitch/2,pitch/2):
        for i in range(8):
            a=angle+(i+.5)*pi/4
            points.append((x+radius*cos(a)/cos(pi/8),20+radius*sin(a)/cos(pi/8)))
    def half(order):
        seq=[]
        for x,y in order:
            while len(seq)>1:
                a,b=seq[-2]
                c,d=seq[-1]
                if (c-a)*(y-b)-(d-b)*(x-a)>1e-7: break
                seq.pop()
            seq.append((x,y))
        return seq[:-1]
    order=sorted(points,key=lambda p:(round(p[0],7),p[1]))
    corners=half(order)+half(reversed(order))
    edges=[]
    for (x,y),(u,v) in zip(corners,corners[1:]+corners[:1]):
        length=hypot(u-x,v-y)
        edges.append((x,y,(u-x)/length,(v-y)/length,length))
    assert len(edges) in (8,10)
    assert abs(sum(e[4] for e in edges)-(2*pitch+16*radius*(sqrt(2)-1)))<1e-5
    for x,y,dx,dy,length in edges:
        assert all(dx*(v-y)-dy*(u-x)>-1e-5 for u,v in points)
    return edges


def slope(a,b):
    _,_,u,v,_=a
    _,_,x,y,_=b
    return max(0,(u*y-v*x)/(1+u*x+v*y))


class Run:
    def __init__(self,b,edge,left,right):
        self.b=b
        self.x,self.y,self.dx,self.dy,self.length=edge
        self.left,self.right=left,right
        self.light=round(3-1.4*self.dx-.8*self.dy)
        self.start=round((self.length-round(self.length))/2,6)
        if self.start<0: self.start+=.5
        self.count=round(self.length-2*self.start)
        assert abs(2*self.start+self.count-self.length)<.00001

    def point(self,u,r,z):
        return [round(self.x+self.dx*u+self.dy*r,6),round(self.y+self.dy*u-self.dx*r,6),z]

    def quad(self,pts,mat,rows,cut=False):
        w,h=len(rows[0]),len(rows)
        if not cut:
            for i,n in enumerate((w,h,w,h)):
                assert abs(dist(pts[i],pts[(i+1)%4])-n)<1e-5
        else:
            assert w==1 and max(dist(a,c) for a in pts for c in pts)<=hypot(1,h)+.00001
        ramp=mat.split()
        art=[[compose.rgba(ramp[min(6,max(0,c))]) for c in row] for row in rows]
        self.b.quad(pts,assemble.sprite(art,'quad'))

    def skin(self,r,z0,z1,mat,shade):
        # Middle columns are whole texels. At a bend, the final column is cut.
        a=self.start
        h=int(abs(z1-z0))
        def paint(u,v,i,n,cut=False):
            if v-u<1e-6:return
            pts=[self.point(q,r,z) for q,z in ((u,z0),(v,z0),(v,z1),(u,z1))]
            self.quad(pts,mat,[[shade(k,j) for k in range(i,i+n)] for j in range(h)],cut)
        paint(a,a+self.count,0,self.count)
        for j in range(ceil(a+self.left*r)):
            paint(max(-self.left*r,a-j-1),a-j,-j-1,1,True)
        for j in range(ceil(a+self.right*r)):
            x=a+self.count+j
            paint(x,min(self.length+self.right*r,x+1),self.count+j,1,True)

    def side(self,r,z,front,mat,shade):
        a,n=self.start,self.count
        def patch(coords,row,cut):
            if not front:
                coords=coords[::-1] if len(coords)==3 else [coords[i] for i in (1,0,3,2)]
                row=row[::-1]
            if len(coords)==3:coords.insert(2,coords[1])
            self.quad([self.point(u,h,z) for u,h in coords],mat,[row],cut)
        patch([(a,r+1),(a+n,r+1),(a+n,r),(a,r)],[shade(i) for i in range(n)],False)
        for sign,t in ((-1,self.left),(1,self.right)):
            low,high=a+r*t,a+(r+1)*t
            for i in range(ceil(high-1e-7)):
                # One cell clipped to the angle bisector, split at its next grid line.
                def end(coords):
                    pts=[(a+(n if sign>0 else 0)+sign*u,d) for u,d in coords]
                    patch(pts if sign>0 else pts[::-1],[shade(n+i if sign>0 else -1-i)],True)
                if i>=low-1e-7:
                    end([(i,r+1),(high,r+1),(i,r+max(0,(i-low)/t))])
                elif low<i+1-1e-7<high:
                    h=r+(i+1-low)/t
                    end([(i,r+1),(i+1,r+1),(i+1,h),(i,h)])
                    end([(i,h),(i+1,h),(low,r),(i,r)])
                else:
                    end([(i,r+1),(min(high,i+1),r+1),(min(low,i+1),r),(i,r)])

    def band(self,lo,hi,z,w,mat,pattern=''):
        l,h=z-w/2,z+w/2
        def surface(i,j):
            if self.mark(i):return 6
            if pattern=='weave':return 5 if j in (0,w-1) else self.light-(i//3+j)%2
            if pattern=='hide':return self.light+int(j in (0,w-1))
            return self.light-int(j==w-1)
        self.skin(lo,h,l,mat,lambda i,j:1+int(j==0))
        self.skin(hi,l,h,mat,surface)
        for r in range(lo,hi):
            for front in (True,False):
                self.side(r,h if front else l,front,mat,
                          lambda i:6 if self.mark(i) else 2+int(r==hi-1)+int(self.light>=4))

    def block(self,u,r,w,h,depth,mat):
        # Discrete pads and notches occupy whole pixels. Keep clear of the folds.
        a=u+self.start
        c=a+w
        z=depth/2
        assert 0<=a<c<=self.length+.00001
        for side in (-1,1):
            x,y=(a,c) if side>0 else (c,a)
            self.quad([self.point(j,k,z*side) for j,k in ((x,r+h),(y,r+h),(y,r),(x,r))],
                      mat,[[5 if self.light>=4 else 4 if mat==IRON else 2]*w]+[[2]*w]*(h-1))
            j,k=(r,r+h) if side<0 else (r+h,r)
            self.quad([self.point(x,v,t) for v,t in ((k,-z),(j,-z),(j,z),(k,z))],
                      mat,[[2]*h]*depth)
        self.quad([self.point(j,r+h,t) for j,t in ((a,-z),(c,-z),(c,z),(a,z))],
                  mat,[[self.light+1]*w]*depth)

    def draw(self,v,mark):
        self.mark=mark
        if v==0: self.band(0,2,0,5,RUBBER)
        elif v==1:self.band(0,1,0,5,LEATHER,'hide')
        elif v==2:
            for z in (-1.5,1.5):self.band(0,2,z,2,RUBBER)
        elif v==3:
            self.band(0,1,0,5,RUBBER)
            for i in range(0,self.count-1,3): self.block(i,1,2,1,5,RUBBER)
        elif v==4:
            self.band(0,1,0,5,IRON)
            for z in (-2,0,2):self.band(1,2,z,1,RUBBER)
        elif v==5:
            self.band(0,1,0,5,RUBBER)
            for i in range(3,self.count-1,9):self.block(i,1,2,3,5,IRON)
        elif v==6:self.band(0,2,0,3,FABRIC,'weave')
        else:
            self.band(0,1,0,5,IRON)
            for i in range(1,self.count-4,7):self.block(i,1,5,2,5,LEATHER)


def draw(b,v,angle=0,*,radius=R,pitch=PITCH):
    assert pitch%12==0 and pitch>2*(radius+4)/cos(pi/8)
    edges=hull(angle,radius,pitch)
    # Arc length from the top tangent at x=0. Follow the material through
    # the corners if a large drum carries a stripe beyond the straight run.
    phase=angle/(pi/4)
    tip=(phase-floor(phase)-.5)*pi/4
    step=2*radius*(sqrt(2)-1)
    travel=(floor(phase)-1.5)*step+radius*sin(tip)/cos(pi/8)
    half=pitch+4*step
    top=next(i for i,e in enumerate(edges) if e[2]<-.99999999 and e[4]>=pitch-1)
    origin=sum(e[4] for e in edges[:top])+edges[top][0]
    cursor=-origin
    for i,e in enumerate(edges):
        run=Run(b,e,slope(edges[i-1],e),slope(e,edges[(i+1)%len(edges)]))
        def mark(k):
            delta=cursor+run.start+k+.5-travel
            return v in (0,1) and abs(delta-round(delta/half)*half)<1
        run.draw(v,mark)
        cursor+=e[4]
