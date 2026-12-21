"""Low, flat button cells. The contact spring and clip stay clear of the polarity stamp."""
NAMES = ('Side clip','Twin tabs','Spring lip','Open tray')


def draw(b,v,active):
    r=(5,5,6,6)[v]
    d=2*r+1
    # Open tray and stamped metal rim with two straight chamfers per side.
    b.box(0,4,0,d+2,1,d-2,'black')
    for s in (-1,1):
        b.box(0,4,s*r,d-4,1,1,'black')
    for z in range(-r,r+1):
        edge=r-abs(z)
        w=d-2*(3 if not edge else 1 if edge<3 else 0)
        strip=''
        for x in range(-w//2+1,w//2+1):
            shine = 5 if -4<=x+z//2<=-2 else 4
            if x*x+z*z>=(r-1)**2:
                shine=6 if z+x<0 else 3
            if (x==0 and abs(z)<=2) or (z==0 and abs(x)<=2):
                shine=1
            strip+=str(shine)
        b.box(0,5,z,w,2,1,'steel',up=[strip],south=['4'*w,'2'*w])
    for s in (-1,1):
        if v==2:
            b.box(0,4,s*(r+1),5,3,1,'iron')
            b.box(0,7,s*r,5,1,3,'gold' if s==1 else 'black')
        else:
            b.box(s*(r+1),5,0,1,2,5,'iron' if v!=3 else 'black')
            if v==0 and s==1: continue
            w=(4,3,0,2)[v]
            b.box(s*(r+1.5-w/2),7,0,w,1,3 if v!=3 else 5,'gold' if v==1 else 'iron' if v==3 else 'steel')
