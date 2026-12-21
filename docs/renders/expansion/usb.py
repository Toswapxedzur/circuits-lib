"""Stamped inlet shells. USB-C has a centred tongue, Micro USB a keyed mouth."""
NAMES = ('USB-C','Micro USB')


def draw(b,v,active):
    w=(15,11)[v]
    h=(7,6)[v]
    b.box(0,4,0,17,1,9,'green')
    b.box(0,5,-2,w-2,h,5,'steel')
    b.box(0,6,1,w-2,h-2,1,'black',south=['0'*(w-2)]*(h-2))
    b.box(0,5,2.5,w-2,1,4,'steel')
    b.box(0,4+h,2.5,w-2 if not v else w,1,4,'steel')
    for s in (-1,1):
        x=s*(w-1)/2
        b.box(x,6,0,1,h-2,9,'steel')
        b.box(x,5,-1,1,1,3,'gold')
        # All four corners of the reversible port turn in by one texel.
        b.box(x-s,6,3,1,1,3,'steel')
        if not v:
            b.box(x-s,h+3,3,1,1,3,'steel')
    contacts = '.g'*((w-5)//2)+'.'
    b.box(0,8,3,w-4,1,3,'black' if v else 'iron',
          up=([contacts]*3,{'g':'F3C155'}),south=([contacts],{'g':'F3C155'}))
