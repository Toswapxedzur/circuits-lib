"""The selected clouded plastic, painted as overlapping runs at world-pixel scale."""
from random import Random

from patterns import PATCHES

# Reuse the contours from the owner's choice. The old tile's spacing is discarded.
PROFILES = tuple(p[-1] for p in PATCHES) + (
    ((1,8),(-2,11),(-4,11),(-4,14),(-1,12),(3,8)),
    ((6,13),(3,16),(0,10),(-4,6),(-6,1)),
    ((0,4),(-2,9),(-3,12),(-1,12),(2,15),(8,13)),
    ((-2,5),(-5,9),(-3,12),(4,10)),
)


def strokes(i,j):
    # A stable choice per cluster, independent of the size being baked.
    # Vary entire runs, never individual texels. Neighbouring clusters can
    # overlap, touch or leave a gap of unmarked plastic.
    rng=Random(f'plastic-A/{i}/{j}')
    cx=14*i+rng.randrange(14)
    cz=7*j+rng.randrange(7)
    profile=rng.choice(PROFILES)
    centre=(min(a for a,b in profile)+max(b for a,b in profile))/2
    scale=rng.choice((.65,.75,.85,.9,1,1.15,1.5))
    mirror=rng.randrange(4)==0
    height=max(3,len(profile)+rng.choice((-1,0,0,1,2,3)))
    tone=rng.choice((-3,-2,-2,-2,-1,1,2,2,2,3))
    # Several of the wider profiles lean sideways, breaking up horizontal bands.
    drift=rng.choice((-1,-1,0,0,0,1,1))
    for row in range(height):
        a,b=profile[row*len(profile)//height]
        lo,hi=round((a-centre)*scale),round((b-centre)*scale)
        if mirror: lo,hi=-hi,-lo
        # A thinner return on the lower edge of a patch.
        value=tone if row<height-1 else (1 if tone>0 else -1)
        shift=drift*((row-height//2)//2)
        yield cz+row-height//2,cx+lo+shift,cx+hi+shift,value


def field(w,h,origin=(0,0)):
    # Sample beyond all four edges so a crop matches the same area in a
    # larger sheet, including strokes that began on a neighbouring plate.
    ox,oz=origin
    pixels=[[0]*w for _ in range(h)]
    for j in range((oz-7)//7,(oz+h+7)//7+1):
        for i in range((ox-28)//14,(ox+w+28)//14+1):
            for y,x0,x1,tone in strokes(i,j):
                if not oz<=y<oz+h: continue
                line=pixels[y-oz]
                for x in range(max(x0-ox,0),min(x1-ox,w)):
                    line[x]=tone
    return pixels


def check_field():
    # The previous tile was 36 × 24. Compare the motifs before lighting or
    # posts can disguise identical repeats in the 24 × 14 sample.
    large=field(288,168)
    blocks={tuple(tuple(row[x:x+36]) for row in large[z:z+24])
            for x in range(0,288,36) for z in range(0,168,24)}
    assert len(blocks)==56
    for x,z,w,h in ((0,0,72,84),(72,0,48,48),(72,48,48,36),(13,17,113,89)):
        assert field(w,h,(x,z))==[row[x:x+w] for row in large[z:z+h]]
