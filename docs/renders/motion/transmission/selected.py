"""Selected metal gears, pulley A and equal-drum rubber loops."""
from math import sin,cos,pi,sqrt,floor,hypot
from models import LooseDrive,preview,WORK,mesh,drive,separate,offset,connected,gear,pulley,belt,rims
from materials import IRON,ORANGE,ALLOY
from socket_art import seat

SIZES=(8,16,24,32,40)
UNIT=2


def spoke(b,k,start,end,width):
    # Every face is a rectangle in this spoke's own coordinate system.
    # Its long edges run directly from the hub to the middle of a rim flat.
    h=width/2
    depth=3
    z=depth/2
    length=end-start
    def face(points,rows):
        rims.panel(b,[rims.pt(k,*p) for p in points],IRON,rows)

    # One continuous highlight along the lit edge. The ribs never staircase.
    for sign in (-1,1):
        u=sign*h
        a,c=(start,end) if sign<0 else (end,start)
        light=(3,4,5,5,4,3,2,2)[(k+sign*2)%8]
        face([(u,a,-z),(u,c,-z),(u,c,z),(u,a,z)],[[light]*length]*depth)
        accent=sign*(1 if k in (0,1,6,7) else -1)
        row=([5]+[4]*(width-2)+[3])[::accent]
        face([(-u,end,sign*z),(u,end,sign*z),(u,start,sign*z),(-u,start,sign*z)],
             [row]*(length-1)+[[x-1 for x in row]])


def wheel(b,n):
    size=n//8
    seat(b)
    r=gear.root(size)
    inner=r-2
    lip=2.5 if size==1 else 3.5
    rims.ring(b,r,inner,-lip,lip,IRON,'flange')
    for i in range(n):
        # Bury each tooth root in the flat it meets, never inside the web.
        a=min(i%size,size-i%size)*2*pi/n
        low=floor((r-2*sin(a))/cos(a)+1e-7)
        assert low*cos(a)+2*sin(a)<=r+1e-6
        assert low*cos(a)>=inner-1e-6
        gear.tooth(b,i,IRON,5,size,start=low)
    width=(2,4,4,6,6)[size-1]
    start=(4,6,7,8,9)[size-1]
    if size>1:
        rims.ring(b,start,3,-2,2,IRON)
    assert width/2<start*rims.K
    for k in range(8):
        before=len(b.data['quads'])
        spoke(b,k,start,inner,width)
        panels=b.data['quads'][before:]
        assert len(panels)==4
        assert [(p['w'],p['h']) for p in panels]==[(inner-start,3),(width,inner-start)]*2


def small_drum(b):
    # The 8 px drum carries the orange bush on the ends. An 8 px square
    # hub inside the belt lane would push its corners through the tread.
    for k in range(8):
        rims.wall(b,k,4,-2.5,2.5,IRON,'tread')
    for s in (-1,1):
        rear,front=(-4.5,-2.5) if s<0 else (2.5,4.5)
        rims.ring(b,7,4,rear,front,ALLOY,'flange',lining=False)
        rims.ring(b,4,3,rear,front,ALLOY,skin=False)
        b.box(0,22 if s>0 else 17,0,4,1,9,ORANGE)
        b.box(2.5*s,18,0,1,4,9,ORANGE)
        for side in (-1,1):
            b.box(0,22 if side>0 else 17,5*s,6,1,1,ORANGE)
            b.box(2.5*side,18,5*s,1,4,1,ORANGE)


def stock(d,pitch):
    # Inside circumference of two straight runs and eight combined flats.
    fitted=2*pitch+8*d*(sqrt(2)-1)
    return UNIT*floor(fitted/UNIT),fitted


def build():
    shaft=LooseDrive('shaft_a')
    drive.draw(shaft,0)
    bar=offset(shaft.data['elements'],4)
    lines=[]
    for i,n in enumerate(SIZES):
        for m in SIZES[i:]:mesh(n//8,m//8)
        g=LooseDrive(f'spoke_{n}')
        wheel(g,n)
        p=LooseDrive(f'drum_{n}')
        if n==8:small_drum(p)
        else:pulley.draw(p,0,n//2)
        for part in (g,p):
            part.finish()
            pieces=part.data['elements']
            assert connected(pieces) and separate(pieces,bar)
            assert sum(connected([e,*bar]) for e in pieces)>=4
        for e in p.data['elements']:
            a,h,z=e['from']
            c,j,t=e['to']
            if z>=2.5 or t<=-2.5:continue
            x,y=max(-a,c),max(20-h,j-20)
            assert max(x,y,(x+y)/sqrt(2))<=n/2
        pitch=12*(i+2)
        nominal,length=stock(n,pitch)
        assert nominal%UNIT==0 and 0<=length-nominal<UNIT
        assert stock(n,pitch+12)[0]==nominal+24
        # The full flange and moving belt clear their neighbours.
        assert 2*(n/2+3)/cos(pi/8)<pitch
        for f in range(25):
            angle=pi*(1-cos(f*pi/24))/2
            loop=LooseDrive(f'rubber_{n}' if f==0 else f'wrap_selected_{f}')
            belt.draw(loop,0,angle,radius=n//2,pitch=pitch)
            assert all(abs(z)<=2.5 for q in loop.data['quads'] for x,y,z in q['corners'])
            if f==0 or n==24:loop.finish()
        print(n,'teeth / drum diameter, stock',nominal,'fitted',round(length,3))
        lines.append(f'{n}\t{pitch//12}\t{nominal}')
    preview.write_preview(WORK,lines)


if __name__=='__main__':build()
