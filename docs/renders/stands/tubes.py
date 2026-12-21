"""A hollow, chamfered tube. The centres of both end windows span the nominal width."""
from inserts import AXIS, WIDTHS

LENS='295E8099 4389A996 51B8D389 70D3F09C 90E2F4BC C4F5FFD9 F9FFFFFF'


def draw(b,width,concave):
    assert width in WIDTHS and type(concave) is bool
    w=width+2
    h=min(w,11)
    depth=5 if width<=8 else 6
    cut=2 if w<11 else 3
    flat=w-2*cut
    top=AXIS+h/2
    finish='red' if concave else 'blue'
    # A signed white engraving remains legible from above even without colour.
    def stamp(i,j):
        mid=(flat-1)//2
        if j==2 and abs(i-mid)<=1: return '+'
        if not concave and j in (1,3) and i==mid: return '+'
        return '5' if i==0 else '3' if i==flat-1 else '4'
    ink=[''.join(stamp(i,j) for i in range(flat)) for j in range(depth)]
    b.box(0,top-1,0,flat,1,depth,finish,up=(ink,{'+':'FFFFFF'}))
    b.box(0,top-h,0,flat,1,depth,finish,up=['1'*flat]*depth)

    for row in range(1,h-1):
        edge=min(row,h-1-row)
        outer=max(0,cut-edge)
        inner=max(1,cut+2-edge)
        y=top-1-row
        for s in (-1,1):
            x=s*(w-outer-inner)/2
            inside='west' if s>0 else 'east'
            b.box(x,y,0,inner-outer,1,depth,finish,**{inside:['1'*depth]})

        def glint(i):
            if i+row==cut+2 and row<=cut+1: return '6'
            if i==inner or row==1: return '5'
            if i==w-1-inner or row==h-2: return '1'
            return '4' if i+row<w-1 else '3'

        line=''.join(glint(i) for i in range(inner,w-inner))
        # Two independent, double-sided panes cap the bore. No internal
        # refraction surface or cutaway is drawn.
        for s in (-1,1):
            b.box(0,y,s*depth/2,len(line),1,0,LENS,south=[line],north=[line[::-1]])
