"""Compression springs with a continuous wire and flat bearing ends.

Body shapes, pitch, end turns and wire section
https://isckc.com/tech-resources/product-tech-library/compression-springs-technical-information/
https://www.gestiondecompras.com/wp-content/uploads/2021/11/compression-spring-en.pdf
"""
from math import cos, pi
import rims
from materials import ALLOY, IRON

BASE = 'loose'
EYE = (32, 16, 100)
NAMES = ('Cylinder', 'Die spring', 'Taper', 'Barrel', 'Hourglass',
         'Variable pitch', 'Reduced ends', 'Open pitch')


class Upright:
    """Turn the wheel grid upright about X. Keep its local texels and mitres."""
    def __init__(self, b):
        self.b = b

    def quad(self, pts, sprite):
        self.b.quad([[x, y, round(20-z, 6)] for x, z, y in pts], sprite)


def shoulder(b, k, side, cells, material):
    """Close the exposed step at a mitre. Clip only the outermost texel."""
    for r, y in sorted(cells):
        # A radial unit measures sec(22.5 degrees) along the actual joint.
        mid = r + cos(pi/8)
        for lo, hi in ((r, mid), (mid, r+1)):
            if side > 0:
                lo, hi = hi, lo
            pts = [rims.pt(k, side*r*rims.K, r, y+j)
                   for r, j in ((lo, 0), (hi, 0), (hi, 1), (lo, 1))]
            rims.panel(b, pts, material, [[2 if side > 0 else 4]], True)


def wind(b, start, pitches, radii, width=2, height=2, material=IRON):
    """One pitch per turn, one outer radius at each turn boundary."""
    assert len(radii) == len(pitches)+1
    # Level the first and last three flats against the spring seats.
    path = [(radii[0], start)] * 3
    y = start
    for pitch, r, end in zip(pitches, radii, radii[1:]):
        path.extend((r+round((end-r)*i/8), y+round(pitch*i/8)) for i in range(8))
        y += pitch
    path.extend([(radii[-1], y)] * 3)

    sections = [{(d, j) for d in range(r-width, r) for j in range(y, y+height)}
                for r, y in path]
    grid = Upright(b)
    for i, (r, y) in enumerate(path):
        k = (i+1) % 8
        before = sections[i-1] if i else set()
        after = sections[i+1] if i+1 < len(path) else set()
        assert not i or sections[i] & before, 'disconnected wire'
        assert i < 8 or not sections[i] & sections[i-8], 'turns intersect'
        assert r-width >= 3
        shoulder(grid, k, -1, sections[i]-before, material)
        shoulder(grid, k, 1, sections[i]-after, material)
        # Local wheel lighting rotated into the upright spring's frame.
        light = (2, 2, 3, 4, 5, 5, 4, 3)[k]
        for outer in (False, True):
            d = r if outer else r-width
            edge = d*rims.K
            n = int(edge)
            bottom, top = (y, y+height) if outer else (y+height, y)
            for a, c, w in ((-edge, -n, 1), (-n, n, 2*n), (n, edge, 1)):
                pts = [rims.pt(k, u, d, t) for u, t in
                       ((a, bottom), (c, bottom), (c, top), (a, top))]
                ink = [[light + int(j == height-1) if outer else 1]*w
                       for j in range(height)]
                rims.panel(grid, pts, material, ink, w == 1)
        for d in range(r-width+1, r+1):
            rims.band(grid, k, d, y, False, material, lambda u: 1)
            rims.band(grid, k, d, y+height, True, material,
                      lambda u: 4 + int(d == r) + int(k in (4, 5)))


def draw(b, v, radius=10):
    r = radius
    narrow = r-4
    pitches, radii, width, height, metal = (
        ((8,)*4, [r]*5, 2, 3, ALLOY),
        ((8,)*4, [r]*5, 3, 4, ALLOY),
        ((8,)*4, [r+2, r, r-2, r-4, r-5], 2, 2, ALLOY),
        ((8,)*4, [narrow, r, r+2, r, narrow], 2, 2, IRON),
        ((8,)*4, [r+2, r-2, narrow, r-2, r+2], 2, 2, ALLOY),
        ((5, 5, 6, 8, 8), [r]*6, 2, 2, IRON),
        ((6, 7, 7, 6), [narrow, r, r, r, narrow], 2, 2, ALLOY),
        ((10,)*3, [r+1]*4, 3, 3, IRON),
    )[v]
    wind(b, 0, pitches, radii, width, height, metal)
