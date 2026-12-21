"""Open conveyors show the rollers turning beneath the same box."""
from belt_a import parcel

NAMES = ('Steel rollers','Wide rollers','Side drive','End stops')


def draw(b,v,active):
    top=(8,9,9,8)[v]
    d=(7,9,7,9)[v]
    wide=v==1
    step=4 if wide else 3
    for x in range(-8 if wide else -7,9,step):
        w=3 if wide else 2
        b.box(x if wide else x-.5,top-2,0,w,2,d,'steel',
              up=[('654' if wide else '64')[::(-1 if active else 1)]]*d)
    for s in (-1,1):
        b.box(0,4,s*(d+1)/2,19,top-5,1,('blue','iron','gold','teal')[v],
              south=[''.join('1' if (i-1)%step==0 else '4' for i in range(19))]+
                    ['3'*19]*(top-7)+['2'*19])
        if v==3:
            b.box(s*9,4,0,1,5,d,'teal')
    if wide:
        # Cross members tie both outboard rails to the nine-unit strip.
        for x in (-6,6):
            b.box(x,4,0,3,2,9,'iron')
    if v==2:
        b.box(-5,4,6,7,5,3,'iron')
        b.box(-5,5,8,3,3,1,'steel')
    parcel(b,active,top)
