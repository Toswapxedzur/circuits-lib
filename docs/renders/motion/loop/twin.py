"""Two rigid decks with independent bogies and an articulated drawbar."""
from math import pi,cos
import numpy as np
from route import OUT, STRAIGHT, bogie, path, clearance
from scene import R, read, board, fleet, plain, preview, ALLOY, CHALK, IRON, RED, GLASS, IVORY, LIGHT
import scene
from check import contacts,track

SPAN=120
PIN=84
BAR=42
LENGTH=2*(STRAIGHT+pi*R)
FRAMES=480
SAMPLES=FRAMES*32
PIVOT=SPAN/2

def solve_deck(s):
    # Use the front bogie's mean station as the independent coordinate.
    a,u,h=bogie(s,R)
    t=s-SPAN
    for _ in range(9):
        b,v,k=bogie(t,R)
        delta=abs(a-b)-SPAN
        if max(abs(delta))<1e-9:break
        t+=delta
    assert max(abs(delta))<1e-7
    return (a+b)/2,(a-b)/SPAN,[(a,u,s,h),(b,v,t,k)]

def travel():
    s=np.linspace(345,345+LENGTH,SAMPLES+1)
    lead=solve_deck(s)
    p=lead[0]-PIN*lead[1]
    t=s-(2*PIN+BAR)
    for _ in range(15):
        trail=solve_deck(t)
        q=trail[0]+PIN*trail[1]
        if max(abs(abs(p-q)-BAR))<1e-8:break
        t+=abs(p-q)-BAR
    assert max(abs(abs(p-q)-BAR))<1e-7
    def along(a,b):return (a*b.conj()).real
    c,u=lead[:2]
    d,v=trail[:2]
    gap=np.maximum.reduce([abs(along(c-d,a))-sum(90*abs(along(b,a))+18*abs(along(1j*b,a))
        for b in (u,v)) for a in (u,v,1j*u,1j*v)])
    assert gap.min()>0
    flange=clearance(s,R)-(R+21)*(1-cos(3/R))
    assert flange>0
    cols=[]
    yaw=[]
    spin_error=[]
    def pose(x,a):
        assert abs(x[-1]-x[0])+abs(a[0]-a[-1])<1e-7
        cols.extend((x.real,x.imag,np.unwrap(np.angle(a))))
    for x,f,trucks in (lead,trail):
        pose(x,f)
        for sign,(a,b,r,h) in zip((1,-1),trucks):
            assert max(abs(a-x-sign*f*PIVOT))<1e-7
            angle=np.angle(b*f.conj())
            yaw.append(angle)
            assert max(abs(angle))<np.deg2rad(17)
            pose(a,b)
            for end in (-18,18):
                axle=a+end*b
                assert max(abs(axle-path(r+np.sign(end)*h,R)))<1e-7
                for side in (-19.5,19.5):
                    wheel=axle+1j*side*b
                    direction=b[1:]+b[:-1]
                    step=along(np.diff(wheel),direction/abs(direction))
                    assert min(step)>0
                    spin=np.r_[0,np.cumsum(step)]/12
                    correction=round(spin[-1]/(2*pi))*2*pi/spin[-1]
                    spin_error.append(abs(correction-1))
                    cols.append(spin*correction)
    pose((p+q)/2,(p-q)/BAR)
    for pair in (yaw[:2],yaw[2:]):assert np.min(np.max(np.abs(pair),axis=0))<1e-7
    # Check the shipped table again at the precision used by the renderer.
    table=np.stack(cols,axis=1)[::32]
    assert table.shape==(FRAMES+1,37)
    np.savetxt(OUT/'twin.tsv',table,fmt='%.10f',delimiter='\t')
    table=np.loadtxt(OUT/'twin.tsv',dtype=np.float32)
    for k in (0,17):
        for offset,sign in [(3,1),(10,-1)]:
            j=k+offset
            pivot=table[:,k:k+2]+sign*PIVOT*np.stack([np.cos(table[:,k+2]),np.sin(table[:,k+2])],axis=-1)
            assert abs(pivot-table[:,j:j+2]).max()<.0001
            assert abs(np.exp(1j*table[0,j+2:j+7])-np.exp(1j*table[-1,j+2:j+7])).max()<.0001
    print(f'{SAMPLES} positions. Max bogie yaw {np.degrees(np.max(np.abs(yaw))):.3f} degrees.')
    print(f'Min deck gap {gap.min():.3f}. Flange allowance remaining {flange:.3f}. Spin correction {max(spin_error):.3%}.')

def draw():
    # Reuse the oval and its single-post stands. Keep the view unobstructed.
    scene.write()
    lines=(OUT/'world.tsv').read_text().splitlines()
    (OUT/'open.tsv').write_text('\n'.join(lines[:1+3*len(scene.route())])+'\n')
    board('longdeck',15,3)
    # Heights below are world heights. Rail head 14, axle 26, post seat 30.
    b=fleet.Assembly('kingpost')
    b.box(0,30,0,6,6,6,plain.BLUE)
    b.finish()
    b=fleet.Assembly('race')
    b.box(0,36,0,20,2,16,IRON)
    b.box(0,38,0,14,1,14,ALLOY)
    b.finish()
    b=fleet.Assembly('bolster')
    b.box(0,39,0,14,1,14,IRON)
    b.box(0,40,0,18,2,18,ALLOY)
    b.box(0,42,0,26,2,20,plain.BLUE)
    b.finish()
    b=fleet.Assembly('hitchseat')
    b.box(0,43,0,8,1,8,IRON)
    b.box(0,41,0,6,1,6,ALLOY)
    b.finish()
    b=fleet.Assembly('drawbar')
    b.box(0,42,0,BAR,1,4,ALLOY)
    b.finish()

    b=fleet.Assembly('saloon')
    b.limits=(100,100,140)
    box=b.box
    box(0,47,0,178,2,34,IRON)
    box(0,49,0,176,7,34,RED)
    box(0,56,0,176,2,34,IVORY)
    box(0,58,0,176,2,34,RED)
    box(0,60,0,176,13,32,GLASS)
    box(0,73,0,176,3,34,RED)
    box(0,76,0,180,2,36,IVORY)
    box(0,78,0,176,3,32,CHALK)
    box(0,81,0,170,1,28,CHALK)
    for s in (-1,1):
        z=s*16.5
        for x in range(-64,65,16):
            box(x,60,z,2,13,1,IVORY)
        for x in range(-56,57,16):
            box(x,70,z,12,1,1,GLASS,south='555555554444',north='444455555555')
        for t in (-1,1):
            box(86*t,60,z,4,13,1,RED)
            box(75*t,60,z,14,13,1,RED)
            box(75*t,62,17.5*s,10,9,1,GLASS)
            box(75*t,50,17.5*s,1,6,1,IRON)
            box(88.5*t,53,12*s,1,2,3,LIGHT if t==1 else RED)
        box(88.5*s,60,0,1,13,2,IRON)
        box(88.5*s,49,0,1,2,18,IRON)
    for x in (-60,0,60):box(x,82,0,16,1,14,ALLOY)
    b.finish()
    preview.write_preview(OUT,[])

def height_checks():
    # At all angles the flange tip is the highest point on the rotating wheel.
    m=read('view_roller3')
    tip=max(np.hypot(x,y-20) for q in m['quads'] for x,y,z in q['corners'])+26
    assert 2<44-tip<3
    assert tip<42
    # Contact chain at zero yaw. Only the mid-plane of the bearing swivels.
    stack=[('view_bogie',0,6,0,0,0,0),('kingpost',0,0,0,0,0,0),('race',0,0,0,0,0,0),
           ('bolster',0,0,0,0,0,0),('longdeck',-60,40,0,0,0,0),('saloon',-60,0,0,0,0,0)]
    g=contacts(stack)
    assert all(g[i]=={i-1,i+1}&g.keys() for i in g),g
    print(f'Deck underside y=44. Flange tip y={tip:.3f}. Clearance {44-tip:.3f}.')
    track()

if __name__=='__main__':
    travel()
    draw()
    height_checks()
