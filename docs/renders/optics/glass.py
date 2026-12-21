"""Transmitting plates, coated cubes and triangular dispersion prisms."""
from math import dist
from generate import assemble

PRISMS=('Tall prism','Flat prism','Right angle','Clamped prism')
SPLITTERS=('Thin plate','Framed plate','Diagonal cube','Cube in shoe')
FILTERS=('Red pane','Green slide','Blue rim','Amber clip')

# The engine draws oriented quads in its opaque pass. Paint the inner
# reflections on those faces, reserving real transparency for box glass.
POLISHED=('426F97','6396BB','86B9D5','9AD8E6','B4ECFA','DAF9FF','F6FFFF')
SPECTRUM=('F38D8C','FFC886','FFF4A9','97ECBB','76C9F2','B3A6F1')
CLEAR='3985B654 5FA4C288 7DD3EB64 7BD2F23C 86E2F981 C5F4FFBA F4FFFFE5'


def prism(b,v):
    # A shallow flat on the apex keeps each end face a non-degenerate quad.
    w,d,h=((13,11,13),(15,13,9),(11,11,11),(13,9,11))[v]
    y=(23-h)//2
    if y>5:
        b.box(0,5,0,7 if v==3 else w-2,y-5,5,'iron' if v!=3 else 'steel')
    if v==2:
        rim=[(-5.5,5.5),(5.5,5.5),(5.5,4.5),(-5.5,-5.5)]
    else:
        rim=[(-w/2,d/2),(w/2,d/2),(.5,-d/2),(-.5,-d/2)]
    if v==3:
        for s in (-1,1):
            b.box(7*s,5,0,1,4,9,'iron')
            b.box(5*s,5,0,3,1,5,'iron')

    def face(corners, pixels):
        b.quad(corners,assemble.sprite([[rgb+'FF' for rgb in row] for row in pixels],'quad'))

    for side,(a,c) in enumerate(zip(rim,rim[1:]+rim[:1])):
        span=round(dist(a,c))
        def shade(i,j):
            if j==h-1: return 6 if i<span//2 else 5
            if j==0: return 1
            if i==0: return 5 if side==0 else 4
            if i==span-1: return 1
            if side==0:
                if 3<=i+(h-1-j)//2<=4: return 5
                return 3 if j>h//3 else 2
            return 2 if j>h//2 else 1
        rows=[[POLISHED[shade(i,j)] for i in range(span)] for j in range(h)]
        if side==0:
            for i,cx in enumerate(SPECTRUM):
                for j in (1,2):
                    rows[j][span-7+i]=cx
        face([(x,t,z) for (x,z),t in ((a,y),(c,y),(c,y+h),(a,y+h))],rows)
    for t in (y,y+h):
        face([(x,t,z) for x,z in rim],[[POLISHED[
            1 if t==y else 6 if i==0 or j==0 else 4 if i>w//2 else 5
        ] for i in range(w)] for j in range(d)])


def splitter(b,v):
    if v<2:
        w,h=((15,13),(11,9))[v]
        y=(23-h)//2
        if v:
            b.box(0,5,0,5,1,3,'iron')
            for s in (-1,1):
                b.box(s*6,7,0,1,9,1,'iron')
            for q in (6,16):
                b.box(0,q,0,13,1,1,'iron')
        b.box(0,y,0,w,h,1,CLEAR,
              south=[''.join('6' if i+j==w//2 else '5' if i+j==w//2+2 else
                             '4' if j==0 or i==0 else '2' if j==h-1 else '3'
                             for i in range(w)) for j in range(h)])
    else:
        w=13 if v==2 else 11
        if v==3:
            b.box(0,5,0,13,1,11,'iron')
            for s in (-1,1):
                b.box(6*s,6,0,1,2,11,'iron')
        y=(23-w)//2
        # The internal coating runs from corner to corner.
        r=w/2
        film=['9AD7ECFF','B6EFF7FF','D4F2FFFF','91C9E8FF']
        rows=[[film[2 if j==w-1 else 1 if (i+j)//4==2 else 0 if i<w else 3]
               for i in range(round(w*2**.5))] for j in range(w)]
        b.quad([(-r,y,r),(r,y,-r),(r,y+w,-r),(-r,y+w,r)],assemble.sprite(rows,'quad'))
        b.box(0,y,0,w,w,w,CLEAR,
              up=[''.join('6' if i+j==w-1 else '5' if not min(i,j) else '3'
                          for i in range(w)) for j in range(w)],
              south=['5'*w]+['5'+'3'*(w-2)+'2']*(w-2)+['2'*w])


def colour(b,v):
    tint=('FF3442','27EA88','3295FF','FFB22C')[v]
    material=' '.join(tint+a for a in ('D4','C0','BC','91','AB'))+' '+tint+'DE FFFEFFE6'
    w,h=((15,13),(13,11),(11,11),(17,9))[v]
    y=(23-h)//2
    b.box(0,4,0,w+2 if v in (1,2) else 9,y-4,3,'iron' if v!=3 else 'steel')
    if v in (1,2):
        for s in (-1,1):
            b.box(s*(w+1)/2,y,0,1,h,3,'black')
        if v==2:
            b.box(0,y+h,0,w+2,1,3,'black')
    if v==3:
        for z in (-1,1):
            b.box(0,y,z,7,1,1,'steel')
    pixels=[''.join('6' if i+j==4 and j<4 else '5' if j==0 or i==0 else
                    '1' if i==w-1 or j==h-1 else '3' for i in range(w))
            for j in range(h)]
    b.box(0,y,0,w,h,1,material,south=pixels)
