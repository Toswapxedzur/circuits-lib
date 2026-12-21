"""Signed shade steps painted into the face of A. One sample per model pixel."""
import pattern_alt

NAMES=('Clouded plastic','Broken glints','Inset squares','Contour lines','Offset bars',*pattern_alt.NAMES)

# Irregular wide patches, drawn as runs so that every corner gets colour.
# Overlap is intentional. Each pair gives a leading edge and a softer body.
PATCHES=(
    (0,0,-2, ((0,9),(0,12),(-3,12),(-3,8),(-5,5))),
    (15,2,2, ((1,7),(0,10),(-3,8),(-1,5))),
    (25,7,-2, ((3,12),(1,11),(0,7),(-3,7),(-3,3))),
    (1,9,2, ((0,7),(-2,9),(-2,12),(3,10),(5,7))),
    (14,10,-3, ((2,10),(0,9),(-1,6),(-1,3))),
    (25,16,2, ((-1,5),(-4,7),(-5,6),(-5,3),(-7,1))),
    (4,17,-2, ((1,4),(0,8),(-3,10),(-3,6),(-4,2))),
    (12,22,2, ((2,7),(0,7),(-2,3))),
)


def cloud():
    grid=[[0]*36 for _ in range(24)]
    for x,z,tone,runs in PATCHES:
        for i,(lo,hi) in enumerate(runs):
            for dx in range(lo,hi):
                grid[(z+i)%24][(x+dx)%36]=tone if i<len(runs)-1 else tone//2
    return grid


CLOUD=cloud()


def tone(index,x,z):
    if index==0:
        # Stagger the patch starts by a whole post on alternate rows.
        return CLOUD[z%24][(x+12*(z//24))%36]
    if index==1:
        # Short stepped streaks grouped into twos and threes. Each spans
        # several pixels, with a quiet interval before the next cluster.
        q=x+2*z
        line=q//19
        p=(z+line*7)%23
        dist=q%19
        if p<7 and dist<4: return -4 if dist<2 else -2
        if 2<=p<6 and 6<=dist<8: return -2
        if 11<=p<19 and 2<=dist<6: return 2
        if 15<=p<20 and 6<=dist<8: return 3
        return 0
    if index==2:
        # A narrow recessed square around each peg, with clipped corners.
        i,j=x%12,z%12
        a,b=abs(i-5.5),abs(j-5.5)
        if max(a,b)>3.5 or a+b>6: return 0
        if max(a,b)==3.5 or a+b==6:
            return 3 if i==2 or j==2 or (i+j==5) else -3
        return 1 if max(a,b)<3.5 else 0
    if index==3:
        # Stepped contours in alternating wide and narrow channels.
        t=(x//3)%16
        wave=(0,0,1,2,3,3,4,4,4,3,3,2,1,1,0,0)[t]
        h=(z+wave)%12
        return (-3,-1,0,0,0,0,1,2,2,0,0,0)[h]
    if index==4:
        # Short offset runs in the lanes between posts. Keep the plastic
        # around each contact unmarked.
        row=(z+2)//12
        i=(x+row*12)%24
        j=(z+2)%12
        if j in (1,2):
            if 2<=i<11: return -3 if j==1 else -1
            if 14<=i<20: return 1 if j==1 else 3
        if 5<=j<=9 and 11<=i<13: return -2 if i==11 else 2
        return 0
    return pattern_alt.tone(index-5,x,z)
