"""RC main gear. A flat saddle and two bent legs carry outboard wheels.
https://www.radicalrc.com/category/main-gear
https://www.dubro.com/products/spring-steel-axle-shafts
The tyre wraps a recessed disc, with a visible axle end and retaining collar.
https://www.dubro.com/products/copy-of-treaded-lightweight-wheel-1-75-3-5
"""
from math import isqrt

import rims
from materials import ALLOY, CHALK, IRON, ORANGE, RUBBER

BASE = 'loose'
EYE = (79, 46, 100)
NAMES = ('Spring strip', 'Twin wires', 'Wide track', 'Bush tyres',
         'Tall legs', 'Straight legs', 'Through axle', 'Twin tyres')


def leg(b, x, y, z, offset, rise, width, depth, material):
    """Splay a strut between two level seats. Its long edges have integral length."""
    length = isqrt(offset**2 + rise**2)
    assert length**2 == offset**2 + rise**2
    # The two sheared faces are solid colours. The other faces keep square texels.
    first = len(b.data['quads'])
    b.blade(x, y, z, width, length, depth, material, 0,
            north=['3'*width]*length, south=['4'*width]*length)
    for face in b.data['quads'][first:]:
        for p in face['corners']:
            if p[1] == y+length:
                p[0] += offset
                p[1] = y+rise


class Wheel:
    def __init__(self, b, x, radius):
        self.b, self.x, self.radius = b, x, radius

    def quad(self, corners, sprite):
        # Map the library wheel's Z axle to X, keeping its lowest flat at y=0.
        self.b.quad([[self.x+z, y-20+self.radius, -x] for x,y,z in corners], sprite)


def wheel(b, x, radius, half, disc):
    w = Wheel(b, x, radius)
    lip = radius-3 if radius <= 9 else 6
    rims.ring(w, radius, lip, -half, half, RUBBER, 'rubber', 1, lining=False)
    for k in range(8):
        rims.wall(w, k, lip, half, half-1, RUBBER)
        rims.wall(w, k, lip, 1-half, -half, RUBBER)
    rims.ring(w, lip, 3, 1-half, half-1, disc, 'flange', skin=False, lining=False)
    b.box(x, radius-3, 0, 2*half-2, 6, 6, disc)


def bearing(b, x, y):
    # A 6 x 6 opening clears all four corners of the rotating 4 x 4 pin.
    for s in (-1, 1):
        b.box(x, y-3, 4*s, 4, 6, 2, IRON)
        b.box(x, y+4*s-1, 0, 4, 2, 10, IRON)


def draw(b, v, radius=8):
    assert radius >= 7
    radius += (0, 0, 0, 3, 0, 0, 1, 0)[v]
    half = (3, 3, 3, 5, 3, 4, 3, 3)[v]
    reach, rise = ((9,12), (8,15), (12,9), (9,12), (8,15), (0,12), (9,12), (6,8))[v]
    seat = 14 if v == 5 else 4
    span = seat+reach
    top = radius+5+rise
    depth = 21 if v in (1, 3, 6) else 9
    b.box(0, top, 0, 12, 3, depth, ORANGE)
    for z in (-6, 6) if depth == 21 else (0,):
        b.stud(0, top+3, z)
    if v == 5:
        b.box(0, top-3, 0, 2*span+4, 3, 6, ALLOY)
    if v == 6:
        b.box(0, radius-2, 0, 2*span, 4, 4, IRON)

    for s in (-1, 1):
        bearing(b, s*span, radius)
        if v == 5:
            b.box(s*span, radius+5, 0, 4, rise-3, 6, ALLOY)
        else:
            for z in (-3, 3) if v == 1 else (0,):
                width, length = (3, 2) if v == 1 else (4, 8 if v in (0, 3, 6) else 5)
                leg(b, s*span, radius+5, z, -s*reach, rise, width, length,
                    IRON if v in (1, 4) else ALLOY)

        start = span if v == 6 else span-3
        edge = span+3
        for _ in range(2 if v == 7 else 1):
            wheel(b, s*(edge+half), radius, half, CHALK if v in (0, 2, 4, 7) else ALLOY)
            b.box(s*(start+edge+1)/2, radius-2, 0, edge+1-start, 4, 4, IRON)
            start = edge+2*half-1
            edge = start+2
        b.box(s*(start+1), radius-2, 0, 2, 4, 4, IRON)
        b.box(s*(start+2.5), radius-1, 0, 1, 2, 2, ALLOY)
