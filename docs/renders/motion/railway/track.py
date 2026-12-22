"""Six pitches of tangent track. X is travel, Z is across the track."""
from materials import IRON, ALLOY, RUBBER, CHALK

NAMES=('Oak sleepers','Concrete ties','Steel ladder','Close sleepers',
       'Ballast bed','Slab track','Twin blocks','Bridge rails')
OAK='47291E 653D28 895334 AA7143 C58B55 DFA96F F9CF90'
DARK='231D21 392B29 543831 6F4D38 926547 AD7C58 D5A075'
CAST='4B5261 707886 93989B B2B4AF CBCCC5 E4E2D8 F6F5EB'
GRIT='333641 4A4D59 646776 858895 989CA8 B5B7BE D5DCE4'
OXIDE='2F2226 553532 764639 93593E AA7857 C19269 DFAD82'
TIES=(-30,-18,-6,6,18,30)
HEAD=19.5


def rail(b,s,v):
    """Wide foot, narrow web, polished rail head. Inside edges are at ±18."""
    z=s*HEAD
    m=(IRON,IRON,IRON,OXIDE,OXIDE,IRON,IRON,IRON)[v]
    b.box(0,8,z,72,1,5,m,up=[t*72 for t in '43323'],south='1'*72)
    b.box(0,9,z,72,3,1,m,south=['2'*72,'3'*72,'2'*72],east='3 2 1')
    # Reflections run along the ground steel, broken into broad bands.
    def strip(i,j):
        k=(i+13*s+j*2)%72
        tone=(5,4,3)[j]
        if 7<=k<15 or 40<=k<45: tone+=1
        if 52<=k<62: tone-=1
        return str(tone)
    b.box(0,12,z,72,2,3,ALLOY,up=[''.join(strip(i,j) for i in range(72)) for j in range(3)],
          south=['3'*72,'2'*72],east='543 322',north=['4'*72,'2'*72])


def timber(b,x,i,w,d,mat,y=4):
    # Long fibres, a few short cuts and one softer edge at the end grain.
    height=8-y
    def grain(c,r):
        a=(i*7+r)%d
        shade=3+int(c==0)-int(c==w-1)
        if c in (1,2) and 5<=a<=12: shade+=1
        if c==w-2 and (a<10 or 23<=a<39): shade-=1
        if c==w//2 and (a in range(19,25) or a in range(43,48)): shade+=1
        if r in (0,d-1): shade-=1
        return str(shade)
    up=[''.join(grain(c,r) for c in range(w)) for r in range(d)]
    end=['4'+'3'*(w-2)+'2']+['3'+'2'*(w-2)+'1']*(height-1)
    b.box(x,y,0,w,height,d,mat,up=up,south=end,north=end,
          east=[''.join('3' if c in range(7,16) or c>=32 else '2' for c in range(d))]+['1'*d]*(height-1))


def concrete(b,x):
    # The neck is lower and narrower than the two rail seats.
    b.box(x,4,0,5,3,24,CAST,up=['54443']*24)
    for s in (-1,1):
        b.box(x,4,19*s,7,4,14,CAST,up=['5544443']*12+['4444433']*2,
              south='5444443 4333332 3333322 2222221')


def ballast(b):
    # Small groups of chips form a stepped shoulder. No per-pixel noise.
    for h,w in enumerate((60,56)):
        def row(j):
            line=list('2'*72)
            for i in range(-1,9):
                start=(3*j+11*i+7*(j//4)+h)%72
                tone=('3','1','4','3','1')[(i+2*j)%5]
                for a in range(1+(j+i)%3): line[(start+a)%72]=tone
            return ''.join(line)
        b.box(0,4+h,0,72,1,w,GRIT,up=[row(j) for j in range(w)],south=row(w+1))


def draw(b,v,*,rectangular_concrete=False):
    assert not rectangular_concrete or v==0
    if v==4: ballast(b)
    if v==5:
        for x in (-24,0,24):
            b.box(x,4,0,24,3,54,CAST,
                  up=['3'+'4'*22+'2' if j not in (0,53) else '3'*24 for j in range(54)],
                  south=['4'*23+'2','3'*23+'1','2'*24])
            for z in (-25,25):
                b.box(x,7,z,24,1,2,CAST,up=['5'*23+'3','4'*23+'3'])
    if v==7:
        # Two stringers carry the shorter ties. The inner check rails sit
        # below and inside the wheel flange envelope.
        for s in (-1,1):
            b.box(0,4,19.5*s,72,2,7,IRON,south=['3'*72,'1'*72])
            b.box(0,8,10*s,72,1,4,IRON)
            b.box(0,9,10*s,72,3,2,IRON,up=['5'*72,'4'*72])
    if v==2:
        for s in (-1,1):
            b.box(0,4,19.5*s,72,2,9,IRON,up=[a*72 for a in '543333332'])
    for i,x in enumerate(range(-32,33,8) if v==3 else TIES):
        if rectangular_concrete:
            end='544443 433332 333322 222221'
            b.box(x,4,0,6,4,52,CAST,up=['444433']+['554443']*50+['444433'],
                  south=end,north=end)
        elif v==0: timber(b,x,i,6,52,OAK)
        elif v==1: concrete(b,x)
        elif v==2:
            b.box(x,6,0,4,2,50,IRON,up=['5442']*50,south='4333 2221')
        elif v==3: timber(b,x,i,5,50,DARK)
        elif v==4: timber(b,x,i,6,50,OAK,6)
        elif v==5:
            for s in (-1,1): b.box(x,7,19.5*s,8,1,9,RUBBER)
        elif v==6:
            b.box(x,5,0,2,2,26,IRON,up=['53']*26)
            for s in (-1,1):
                b.box(x,4,19.5*s,8,4,13,CAST,up=['55444443']*13)
        elif v==7: timber(b,x,i,7,52,DARK,6)
        # A pair of hold-downs on each seat. Low inside clips leave room
        # for the deeper inboard flange on train wheel A.
        for s in (-1,1):
            for pos in (16,23):
                if v in (0,3,4,7):
                    b.box(x,8,pos*s,2,1,2,IRON,up='43 32')
                else:
                    b.box(x,8,pos*s,4,1,2,IRON,up='4443 3332')
                    b.box(x,9,pos*s,2,1,2,ALLOY,up='54 32')
    for s in (-1,1): rail(b,s,v)
