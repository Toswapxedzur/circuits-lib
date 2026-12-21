"""A recessed socket with a centre pin, facing out or up."""
NAMES = ('Front entry','Top entry')


def draw(b,v,active):
    def piece(x,y,z,w,h,d,mat):
        if v:
            b.box(x,4+z+4.5-d/2,4.5-y-h/2,w,d,h,mat)
        else:
            b.box(x,4+y,z,w,h,d,mat)
    piece(0,0,-2,9,9,5,'black')
    for s in (-1,1):
        piece(s*3.5,0,2,2,9,3,'black')
        piece(0,0 if s<0 else 7,2,5,2,3,'black')
        piece(3*s,1,4,1,7,1,'steel')
        piece(0,1 if s<0 else 7,4,5,1,1,'steel')
    piece(0,4,2,1,1,3,'gold')
