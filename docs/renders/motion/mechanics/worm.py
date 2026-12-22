"""Octagonal screw gears. KHK's worm shafts and bored sleeves show the
threaded land between end journals and the option of one or two starts.
https://khkgears.net/pdf/2023/worm-gears.pdf#page=8
https://khkgears.net/pdf/worm-tech.pdf#page=4
"""
from math import cos,pi
import rims
from materials import IRON, ALLOY, ORANGE, CHALK

BASE = 'loose'
EYE = (112, 20, 58)
NAMES = ('Single start', 'Two starts', 'Left hand', 'Wide thread',
         'Deep thread', 'Twin journals', 'Fine pitch', 'Steep lead')

# Core radius, tooth height and width, lead per revolution, starts, end land.
PROFILES = (
    (6, 3, 3, 8, 1, 1), (6, 3, 4, 16, 2, 1), (7, 3, 4, -10, 1, 2),
    (6, 3, 6, 12, 1, 1), (5, 5, 3, 10, 1, 2), (7, 2, 3, 8, 1, 4),
    (7, 2, 2, 6, 1, 1), (5, 4, 5, 16, 1, 3),
)


def seam(b, k, side, base, top, a, c, mat):
    """Only the step between adjacent flats is exposed at the mitre."""
    if a == c:
        return
    for r in range(base, top):
        # Clip this radial pixel against the same 22.5 degree seam as the bands.
        mid = r+cos(pi/8)
        for x,y in ((r,mid),(mid,r+1)):
            if side > 0:x,y=y,x
            pts = [rims.pt(k, side*rims.K*d, d, z) for d,z in ((x,a),(y,a),(y,c),(x,c))]
            shade = (2, 4, 5, 5, 4, 2, 1, 1)[(k+2*side)%8]
            rims.panel(b, pts, mat, [[shade]]*int(c-a), join=True)


def thread(b, k0, radius, height, width, lead, length, mat):
    """A continuous helix. Successive facets overlap along the shaft axis."""
    step = 1 if lead > 0 else -1
    offsets = [i*abs(lead)//8 for i in range(length*8//abs(lead)+1)]
    starts = [z-length/2 for z in offsets if z+width <= length]
    tip = radius+height
    for i, z in enumerate(starts):
        k = (k0+step*i)%8
        end = z+width
        prev_end = starts[i-1]+width if i else z
        next_z = starts[i+1] if i+1 < len(starts) else end
        assert z <= prev_end <= end and z <= next_z <= end
        if i:
            assert prev_end > z
        # Keep a line of reflected light on the steel under the thread.
        tread = mat.split()
        tread[:2] = [tread[1],tread[2]]
        rims.wall(b, k, tip, z, end, ' '.join(tread), 'tread')
        shade = (2, 3, 4, 5, 4, 3, 2, 2)[k]
        for r in range(radius+1, tip+1):
            def ink(u):
                return shade + int(r == tip) - int(r == radius+1)
            rims.band(b, k, r, z, False, mat, ink)
            rims.band(b, k, r, end, True, mat, ink)
        seam(b, k, -step, radius, tip, prev_end, end, mat)
        seam(b, k, step, radius, tip, z, next_z, mat)


def draw(b, v, length=32):
    radius, height, width, lead, starts, land = PROFILES[v]
    assert abs(lead)//starts > width and length >= abs(lead)+width
    half = length//2
    assert length == 2*half
    # Leave the liner proud by half a pixel at each end of the barrel.
    sleeve = length+2*land+1
    for s in (-1,1):
        b.box(0, 22 if s > 0 else 17, 0, 6, 1, sleeve, ORANGE,
              south='655443' if s > 0 else '433222')
        b.box(s*2.5, 18, 0, 1, 4, sleeve, ORANGE)
    core = CHALK if v == 3 else IRON
    mat = CHALK if v == 3 else ALLOY
    neck = max(5, radius-1)
    for k in range(8):
        rims.wall(b, k, radius, -half-1, half+1, core)
        light = (2, 3, 4, 5, 4, 3, 2, 2)[k]
        for s in (-1,1):
            a, c = sorted((s*(half+1), s*(half+land)))
            if land > 1:
                rims.wall(b, k, neck, a, c, mat)
            for r in range(4, radius+1):
                inset = land > 1 and r <= neck
                z = s*(half+(land if inset else 1))
                rims.band(b, k, r, z, s>0, mat if inset else core, lambda u: light)
    for i in range(starts):
        thread(b, 3+i*8//starts, radius, height, width, lead, length, mat)
