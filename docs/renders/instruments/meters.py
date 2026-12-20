"""Eight matched meter cases. Pivot and scale share one local coordinate system."""
import math
from compose import assemble

NAMES=['Ivory dial','Strip gauge','Centre zero','Tall face','Brass bezel','Side scale','Inverted arc','Dark dial']
# Width, depth, base height, rim width, case material, dial paper.
CASES=[
    (17,15,3,1,'black','FFF1CA'),
    (19,9,2,1,'iron','EDF5F5'),
    (19,15,3,1,'white','E2ECED'),
    (13,17,4,1,'teal','FFFDF2'),
    (19,17,4,2,'gold','F8E6B8'),
    (15,13,2,1,'white','213B4A'),
    (17,13,3,1,'iron','F5F4DB'),
    (19,15,3,1,'black','192436')]
STOPS=[w//2 for w,*_ in CASES]
GLASS='41688940 5387B639 7D9FC422 C4EDFF0B D8F6FF16 E0F8FF34 F9FFFF64'


def strip(b,x,z,y,dx,dz,width,colour):
    """An oriented sheet from x,z to x+dx,z+dz. No stepped needle or extra depth."""
    dist=math.hypot(dx,dz)
    a,bz=-dz*width/(2*dist),dx*width/(2*dist)
    corners=[[x-a,y,z-bz],[x+a,y,z+bz],[x+a+dx,y,z+bz+dz],[x-a+dx,y,z-bz+dz]]
    sprite=assemble.sprite([[colour+'FF']],'quad')
    b.data['quads'].append(dict(corners=corners,w=1,h=1,sprite=sprite))


def letter(b,x,z,y,kind,ink,scale=1.0):
    # Simple printed unit glyphs with straight diagonals.
    def stroke(u,k,dx,dz,width):
        strip(b,x+scale*u,z+scale*k,y,scale*dx,scale*dz,scale*width,ink)
    if kind=='V':
        stroke(-1.45,-1.58,1.45,3.25,.82)
        stroke(1.45,-1.58,-1.45,3.25,.82)
    else:
        stroke(-1.45,1.6,1.45,-3.25,.82)
        stroke(1.45,1.6,-1.45,-3.25,.82)
        stroke(-.95,.35,1.9,0,.63)


def draw(b,v,kind):
    w,d,h,r,case,paper=CASES[v]
    W,D=w-2*r,d-2*r
    dark=v in (5,7)
    ink='F0F6F8' if dark else '1E2A37'
    needle=('FF6946' if dark else 'D62B23') if kind=='V' else ('62DFFF' if dark else '1656CB')
    warn='FB6544' if dark else 'D04A30'
    # Unbroken lower case with a narrow upper-left reflection. Selected variations have
    # a printed unit tab or a metal shoulder, not additional mouldings around the dial.
    body='black' if v in (2,4) else case
    b.box(0,4,0,w,h,d,body,up=(['p'*w]*d,{'p':paper}),
          south=['4'*(w//3)+'3'*(w-w//3)]+['3'*(w-2)+'22']*(h-2)+['2'*(w-3)+'111'])
    y=4+h
    for s in (-1,1):
        b.box(0,y,s*(d-r)/2,w,1,r,case)
        b.box(s*(w-r)/2,y,0,r,1,D,case)
    # Single flush cover. The lip catches a larger reflection than the centre.
    glass=['5'*(W//3)+'4'*(W-W//3)]+['4'+'3'*(W-1)]*(D-2)+['3'*W]
    b.box(0,y+1,0,W,0,D,GLASS,up=glass)
    print_y=y+.075
    t=.68 if kind=='V' else .34
    if v in (1,5):
        # Straight scale with a travelling index in two different orientations.
        vert=v==5
        lx,lz=(-3.1,0) if vert else (-5.9,0)
        for i in range(11):
            x,z=(3.8,4.4-.88*i) if vert else (-2.5+i,-1.8)
            depth=1.65 if i%5==0 else .93
            strip(b,x,z,print_y,-depth if vert else 0,0 if vert else depth,.39,
                  warn if i>8 else ink)
        if vert:
            strip(b,.25,4.4-8.8*t,y+.38,4.55,0,.72,needle)
            strip(b,.2,-4.55,print_y,0,9.1,.45,'607687')
        else:
            strip(b,-2.5+t*10,2.27,y+.38,0,-4.6,.68,needle)
            strip(b,-2.9,2.13,print_y,10.7,0,.48,'7F949C')
    else:
        # Pivot, radius, angular range, tick count, location of unit and dial orientation.
        cx,cz,rad,sweep,n,lx,lz,flip={
            0:(0,3.4,8.5,49,10,-4.5,3.2,1),
            2:(0,1.15,6.6,67,12,0,4.25,1),
            3:(0,1.0,7.1,37,8,0,4.7,1),
            4:(0,4.3,9.0,48,8,-4.7,3.6,1),
            6:(0,-3.4,7.45,55,10,4.8,-3,-1),
            7:(0,1.0,6.5,72,12,0,4.0,1),
        }[v]
        def direction(f):
            angle=math.radians((2*f-1)*sweep)
            return math.sin(angle),-flip*math.cos(angle)
        if v in (0,2,4,7):
            for i in range(32):
                a,c=direction(i/32)
                u,k=direction((i+1)/32)
                col=warn if v!=2 and i>=26 else ink
                strip(b,cx+a*rad,cz+c*rad,print_y,(u-a)*rad,(k-c)*rad,.36,col)
        for i in range(n+1):
            u,k=direction(i/n)
            length=1.85 if i in (0,n//2,n) else 1.22 if i%2==0 else .72
            col=warn if (i>n*.8 and v!=2) or (v==2 and i==n//2) else ink
            strip(b,cx+rad*u,cz+rad*k,print_y,-length*u,-length*k,.55 if length>1.5 else .39,col)
        if v==2:
            strip(b,-6.7,2.6,print_y,2,0,.48,ink)
            strip(b,4.7,2.6,print_y,2,0,.48,ink)
            strip(b,5.7,1.6,print_y,0,2,.48,ink)
        u,k=direction(t)
        strip(b,cx,cz,y+.41,u*(rad-.35),k*(rad-.35),.71,needle)
        b.box(cx,y+.60,cz,2,0,2,'steel' if dark else 'black',up='65 34' if dark else '43 21')
    letter(b,lx,lz,print_y,kind,ink,[.92,.9,.8,.95,.94,.95,.83,.84][v])
