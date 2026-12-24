"""Rigid, pin-linked vehicles on paired rails. World XZ is the track plane."""
from math import pi
from pathlib import Path
import numpy as np
OUT=Path('display/build/loop')
N=5
W=36
LINK=30
STRAIGHT=360
FRAMES=384
SAMPLES=FRAMES*64

def path(s,r):
    # Two equal halves, each a tangent followed by a semicircle.
    half=STRAIGHT+pi*r
    q=s%half
    mirror=np.where(s%(2*half)<half,1.,-1.)
    a=np.maximum(0,q-STRAIGHT)/r
    return mirror*(np.minimum(q,STRAIGHT)-STRAIGHT/2+r*np.sin(a)-1j*r*np.cos(a))

def bogie(s,r):
    # s is the mean station. The bogie midpoint is on the chord, not the arc.
    h=18.
    for _ in range(6):
        front,back=path(s+h,r),path(s-h,r)
        h=h*W/abs(front-back)
    u=(front-back)/W
    assert np.max(abs(abs(u)-1))<1e-9
    return (front+back)/2,u,h

def follow(pin,s,r):
    # Axial pin spacing is 48 per car, with a rigid 30 px link between cars.
    t=s-(48+LINK)
    for _ in range(9):
        c,u,h=bogie(t,r)
        t+=abs(pin-c-24*u)-LINK
    assert max(abs(abs(pin-c-24*u)-LINK))<1e-6
    return t,c,u,h

def clearance(s,r):
    c,u,h=bogie(s,r)
    worst=10.
    # At railhead height the swept octagonal flange can reach this far fore/aft.
    overhang=np.sqrt((14/np.cos(pi/8))**2-12**2)
    for sign in (-1,1):
        for x in (-18,18):
            for reach in np.linspace(-overhang,overhang,17):
                p=c+u*(x+reach+17j*sign)
                # Signed offset from the centre of the oval, positive inwards.
                offset=r-abs(p-np.clip(p.real,-STRAIGHT/2,STRAIGHT/2))
                worst=min(worst,min(18-sign*offset))
    return worst

def gap(c,u,d,v):
    # Oriented rectangles including the board edges. Check all four separating axes.
    return np.maximum.reduce([abs(((c-d)*a.conj()).real)-
          sum(30*abs((b*a.conj()).real)+18*abs((b*a.conj()).imag) for b in (u,v))
          for a in (u,v,u*1j,v*1j)])

def run():
    r=672/pi
    length=2*(STRAIGHT+pi*r)
    s=np.arange(SAMPLES+1)*length/SAMPLES
    tight=clearance(s,r/2)
    wide=clearance(s,r)
    # Rail quads form six-pixel chords. Bound the largest deviation at the outside edge.
    chord=(r+21)*(1-np.cos(3/r))
    assert tight<0 and wide>chord
    cars=[]
    for i in range(N):
        if i==0:c,u,h=bogie(s,r)
        else:s,c,u,h=follow(c-24*u,s,r)
        assert np.max(abs(abs(path(s+h,r)-path(s-h,r))-36))<1e-6
        assert abs(c[0]-c[-1])+abs(u[0]-u[-1])<1e-8
        cars.append((c,u))
    margin=min(gap(c,u,d,v).min() for i,(c,u) in enumerate(cars) for d,v in cars[:i])
    assert margin>0
    # A bounding sphere per wheel encloses even the flange tips and hub.
    # Centre on the hub axis at the wheel median plane.
    wheel_radius=np.hypot(14/np.cos(pi/8),4.5)
    wheel_gap=min(np.min(abs(c+u*(x+1j*y)-d-v*(l+1j*m)))-2*wheel_radius
        for (c,u),(d,v) in zip(cars,cars[1:])
        for x in (-18,18) for y in (-19.5,19.5) for l in (-18,18) for m in (-19.5,19.5))
    assert wheel_gap>0,wheel_gap
    cols=[]
    drift=[]
    for i,(c,u) in enumerate(cars):
        yaw=np.unwrap(np.angle(u))
        cols.extend([c.real,c.imag,yaw])
        # Integrate each wheel's own longitudinal travel. Outboard tyres travel farther.
        for end in (-18,18):
            for side in (-19.5,19.5):
                p=c+u*(end+1j*side)
                delta=(np.diff(p)*np.exp(-.5j*(yaw[1:]+yaw[:-1]))).real
                assert np.all(delta>0)
                spin=np.r_[0,np.cumsum(delta)]/12
                assert abs(spin[-1]*12-(length-side*2*pi))<length*(1-np.sqrt(1-(18/r)**2))
                # Close the illustration on full revolutions. Do not change any car pose.
                factor=round(spin[-1]/(2*pi))*2*pi/spin[-1]
                drift.append(abs(factor-1))
                assert abs(factor-1)<.013
                cols.append(spin*factor)
        if i:
            a,b=cars[i-1]
            p,q=a-24*b,c+24*u
            assert np.max(abs(abs(p-q)-LINK))<1e-6
            cols.extend([((p+q)/2).real,((p+q)/2).imag,np.angle(p-q)])
    # Include one extra pose for closure checks, never present it twice in the loop.
    np.savetxt(OUT/'motion.tsv',np.stack(cols,axis=1)[::64],fmt='%.10f',delimiter='\t')
    msg=f'''Centreline length {length:.0f} px. Radius {r:.5f} px. Rail centres 39 px apart.
{SAMPLES} stations per vehicle, {N} vehicles, {N*4} independently rolling wheels.
Closed positions and headings within 1e-8 px/rad. Wheelbase 36 and link distances {LINK} within 1e-6 px.
Minimum separation on a car separating axis {margin:.4f} px.
Minimum adjacent wheel envelope clearance {wheel_gap:.4f} px.
Maximum illustration spin correction {max(drift):.3%}.
Tight R={r/2:.3f} flange envelope margin {tight:.4f} px.
Wide R={r:.3f} flange envelope margin {wide:.4f} px before chord allowance {chord:.4f} px.
'''
    print(msg)
    (OUT/'motion.txt').write_text(msg)

if __name__=='__main__':run()
