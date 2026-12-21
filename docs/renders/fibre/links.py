"""Fixed-length centreline segments and a shared cross section at each bend."""
from math import sin,cos,pi,hypot,acos,degrees,dist


def plus(a,b): return tuple(x+y for x,y in zip(a,b))
def times(a,s): return tuple(x*s for x in a)
def dot(a,b): return sum(x*y for x,y in zip(a,b))
def unit(a): return times(a,1/hypot(*a))
def cross(a,b):
    x,y,z=a
    u,v,w=b
    return y*w-z*v,z*u-x*w,x*v-y*u


def route(start,end,yaw,count=20,step=4):
    # First and last links follow the port axes. Two distributed bends set
    # the lateral offset and take up slack. Solve closure with Newton steps.
    dy=end[1]-start[1]
    ts=[i/(count-1) for i in range(count)]
    weights=[sin(t*pi) for t in ts]
    rise=[dy*s/sum(weights) for s in weights]
    a,b=1.1,.6
    for _ in range(32):
        xx=xz=zx=zz=0
        pts=[start]
        for t,h,s in zip(ts,rise,weights):
            u=sin(2*t*pi)
            phase=yaw*t+a*s+b*u
            length=(step*step-h*h)**.5
            x,z=length*sin(phase),length*cos(phase)
            pts.append(plus(pts[-1],(x,h,z)))
            xx+=s*z
            xz+=u*z
            zx-=s*x
            zz-=u*x
        rx,_,rz=plus(end,times(pts[-1],-1))
        if hypot(rx,rz)<1e-7: break
        det=xx*zz-xz*zx
        a+=(zz*rx-xz*rz)/det
        b+=(xx*rz-zx*rx)/det
    assert dist(pts[-1],end)<1e-6
    assert all(abs(dist(p,q)-step)<1e-6 for p,q in zip(pts,pts[1:]))
    return pts


def sections(pts,w):
    tangents=[unit(plus(q,times(p,-1))) for p,q in zip(pts,pts[1:])]
    angles=[degrees(acos(max(-1,min(1,dot(a,b))))) for a,b in zip(tangents,tangents[1:])]
    assert max(angles)<35,max(angles)
    rings=[]
    for i,p in enumerate(pts):
        a,b=tangents[max(0,i-1)],tangents[min(i,len(tangents)-1)]
        mid=unit(plus(a,b))
        side=unit(cross((0,1,0) if abs(mid[1])<.99 else (0,0,-1),mid))
        up=cross(mid,side)
        # Every pair of neighbours reuses the same mitred ring.
        bend=plus(b,times(a,-1))
        if hypot(*bend)>1e-7:
            bend=unit(bend)
            def widen(v): return plus(v,times(bend,dot(bend,v)*(1/dot(mid,a)-1)))
            side,up=widen(side),widen(up)
        rings.append([plus(p,times(plus(times(side,x),times(up,y)),w/2))
                      for x,y in ((-1,1),(1,1),(1,-1),(-1,-1))])
    return rings,max(angles)


def live(angle):
    # Medium H tube, half-depth 9, socket shoulder 6, seated plug body 6.
    start=(-18,11.5,-42+4.5+12)
    end=(18-21*sin(angle),17.5,42-21*cos(angle))
    return route(start,end,angle,20)


def sweep():
    pts=[(-22,12,0)]
    for deg in [0,-22,-44,-66,-66,-44,-22,0,22,44,66,66,44,22,0]:
        t=deg*pi/180
        pts.append(plus(pts[-1],(4*cos(t),0,4*sin(t))))
    return pts
