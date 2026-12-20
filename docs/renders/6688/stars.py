"""Star lamp and loose optical accessories, from the 6688 additions chart."""
from itertools import groupby

PARTS = {
    'projector': ('Star projector', 'loose', 11),
    'dome': ('Projector dome', 'loose', 11),
    'clearrod': ('Clear rod', 'loose', 11),
}

SHELL = '85380E BD5F12 DD7C13 F0971D FFB531 FFD35F FFEFA2'
LENS = '090D21 101B35 172951 244283 376EAB 8DCFEE E2FCFF'
CLEAR = '497897CD 6397B8A8 85B8CE72 A4CADA42 C1E9F65E D7F8FFAB F8FFFFE8'


def lamp(b, v):
    # A square 3 x 3 snap footprint leaves eight contacts clear around the lamp.
    b.box(0,4,0,33,2,33,'white')
    b.box(0,6,0,33,1,33,SHELL)
    for x in (-12,0,12):
        for z in (-12,0,12):
            if x or z:
                b.stud(x,7,z)

    sites = [(-5,-2),(5,-2),(0,5)]
    if v == 0:
        # Simple square moulding with a flush panel of three small objectives.
        b.box(0,7,0,17,11,17,SHELL,
              south=['5'*10+'4'*7]+['4'+'3'*15+'2']*9+['2'*17])
        b.box(0,18,-5.5,3,1,2,'red',up='655 432')
        for x,z in sites:
            b.box(x,18,z,3,1,3,LENS,up='451 210 100')
    elif v == 1:
        # Broad turntable on a low pedestal. Recess the lenses inside its lip.
        b.box(0,7,0,15,5,15,SHELL)
        b.box(0,12,0,13,1,13,'amber')
        b.box(0,13,0,19,4,13,SHELL)
        for s in (-1,1):
            b.box(0,13,s*8,13,4,3,SHELL)
            b.box(0,17,s*9,13,2,1,'gold')
            b.box(s*9,17,0,1,2,13,'gold')
            for t in (-1,1):
                b.box(s*7.5,13,t*7,2,6,1,'gold')
                b.box(s*7,13,t*8,1,6,1,'gold')
        for x,z in sites:
            b.box(x+.5,17,z+.5,4,1,4,LENS,up='2452 3621 2100 1001')
    elif v == 2:
        # Separate high barrels above a triangular bank of amber sockets.
        b.box(0,7,0,17,5,17,SHELL)
        for x,z in [(-5,-4),(5,-4),(0,5)]:
            b.box(x,12,z,7,6,7,SHELL)
            b.box(x,18,z,5,2,5,'black',up='43332 32221 32221 32221 21111')
            b.box(x,20,z,3,1,3,LENS,up='561 320 110')
    else:
        # A dark glass window framed by two raised grip rails and a rear spine.
        b.box(0,7,0,19,8,15,SHELL)
        b.box(0,15,0,15,1,15,'black',up=['3'*15]+['2'*14+'1']*13+['1'*15])
        for s in (-1,1):
            b.box(s*8.5,15,0,2,3,15,SHELL)
        b.box(0,15,-8,15,3,1,SHELL)
        b.box(0,15,8,15,1,1,SHELL)
        for x,z in [(-5,-3),(5,-3),(0,4)]:
            b.box(x,16,z,5,1,5,'gold',up='55554 54443 54443 54443 43332')
            b.box(x,17,z,3,1,3,LENS,up='461 310 100')
    # Central drive dog for the slip-on cover.
    y = (18,17,12,16)[v]
    b.box(0,y,0,3,2,3,'amber',up='555 544 433')
    b.box(0,y+2,0,1,22-y,1,'cream',up='6')


def runs(points):
    """Merge a set of lattice positions into inclusive runs."""
    for _,group in groupby(enumerate(sorted(points)),lambda pair: pair[1]-pair[0]):
        values = [i for _,i in group]
        yield values[0],values[-1]


def dome(b, v):
    # Each profile is a stack of open, interlocking skirts. Treads and risers
    # are individual panes, so the whole underside is hollow even in clear resin.
    profiles = (
        [(15,4),(14,4),(12,3),(9,2),(5,1)],
        [(16,3),(13,3),(10,3),(7,3),(4,3)],
        [(16,4),(14,4),(10,3),(6,2)],
        [(15,2),(14,6),(11,4),(7,3),(4,2)],
    )
    def footprint(r):
        def inside(x,z):
            if v == 0:
                return x*x+z*z <= (r+.4)**2
            if v == 1:  # three facets, point facing the back
                return abs(x)*2 <= z+r+2 and z <= r*3//4+1
            if v == 2:  # hexagonal
                return abs(x)*2+abs(z) <= 2*r+1 and abs(z) <= (5*r+3)//6
            return abs(x)+abs(z) <= r+r//2
        return {(x,z) for x in range(-r,r+1) for z in range(-r,r+1) if inside(x,z)}

    tiers = [(footprint(r),h) for r,h in profiles[v]]
    y = 4
    for k,(cells,h) in enumerate(tiers):
        # Continuous vertical strips. Catch light on the left and at the lip.
        for dx,dz in ((1,0),(-1,0),(0,1),(0,-1)):
            edges = sorted((x,z) if dx else (z,x) for x,z in cells
                           if (x+dx,z+dz) not in cells)
            for u,edge in groupby(edges,lambda p:p[0]):
                for lo,hi in runs(t for _,t in edge):
                    n = hi-lo+1
                    mid = (lo+hi)/2
                    line = u+(dx+dz)*.5
                    lit = dx<0 or (dz<0 and mid<0)
                    rows = [('5' if lit else '4')*n]+[('4' if lit else '3')*n]*(h-1)
                    if k == 0:
                        rows[-1] = '1'*n
                    if dx:
                        b.box(line,y,mid,0,h,n,CLEAR,east=rows,west=rows)
                    else:
                        b.box(mid,y,line,n,h,0,CLEAR,south=rows,north=rows)
        y += h
        ledge = cells - (tiers[k+1][0] if k+1<len(tiers) else set())
        for z,row in groupby(sorted((z,x) for x,z in ledge),lambda p:p[0]):
            for a,c in runs(x for _,x in row):
                stripe = ''.join('6' if -7<=x<=-5 and z<0 else
                                 '5' if x<0 and z<=0 else '4' for x in range(a,c+1))
                b.box((a+c)/2,y,z,c-a+1,0,1,CLEAR,up=stripe,down=stripe)
    # Inward-facing, keyed sleeve below the crown.
    b.box(0,y-5,0,3,5,3,CLEAR,south=['525']*5,down='111 101 111')


def rod(b, v):
    # Simple prism, octagon, flutes, and end ferrule all use the same clear resin.
    def shaft(left,right,y,d,h):
        width = right-left+1
        glint = ''.join('6' if x < -8 or 3 <= x <= 5 else '5'
                        for x in range(left,right+1))
        b.box((left+right)/2,y,0,width,h,d,CLEAR,
              up=[glint]+['4'*width]*(d-1),
              south=['3'*width]*(h-1)+['1'*width],
              east=['5'+'2'*(d-1)]*h)
    if v == 0:
        shaft(-17,17,4,3,3)
    elif v == 1:
        shaft(-17,17,4,3,1)
        shaft(-17,17,5,5,3)
        shaft(-17,17,8,3,1)
    elif v == 2:
        shaft(-17,17,4,3,3)
        for s in (-1,1):
            b.box(0,5,s*2,31,1,1,CLEAR,up='5'*31,south='2'*31)
        b.box(0,7,0,31,1,1,CLEAR,up='6'*11+'5'*20)
    else:
        shaft(-16,12,5,3,3)
        shaft(-18,-17,4,5,5)
        shaft(13,14,4,5,5)
        shaft(15,18,6,1,1)


def draw(b,key,v):
    {'projector':lamp,'dome':dome,'clearrod':rod}[key](b,v)
