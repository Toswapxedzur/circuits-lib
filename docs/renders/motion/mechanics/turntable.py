"""Slewing bearing with a fixed foot and a rotating, studded load plate.

The bearing between mounting plates follows the Vention turntable.
https://docs.vention.com/docs/en/turntable
The optional external drive and rectangular or round load platforms follow
https://www.cisco-eagle.com/uploads/Advance-Lifts/Lift-Tilters-Catalog.pdf#page=73
"""
import gear
import rims
from materials import ALLOY, IRON, ORANGE

BASE = 'orange'
EYE = (52, 69, 100)
NAMES = ('Straight bridge', 'Square plate', 'Cross arms', 'Twin rails',
         'Geared table', 'Open ring', 'Wide saddle', 'Belt drive')


class Horizontal:
    """Turn the octagon's Z axle upright, keeping the winding and texel grid."""
    def __init__(self, b, height=0):
        self.b = b
        self.height = height

    def quad(self, corners, sprite):
        self.b.quad([[x, z + self.height, 20 - y] for x, y, z in corners], sprite)


def bearing(b, v):
    # The lower plate stays clear of both fixed studs. The axle runs
    # through the centre of the race, below the moving load plate.
    bottom = 6
    top = 9 if v != 7 else 15
    b.box(0, 4, 0, 16, 2, 9, ALLOY)
    b.box(0, bottom, 0, 5, top - bottom, 5, IRON)
    ring = Horizontal(b)
    if v == 7:
        # Two lips flanking a five-pixel belt lane.
        rims.ring(ring, 9, 4, bottom, top, IRON, skin=False)
        for k in range(8):
            rims.wall(ring, k, 9, 8, 13, IRON, 'tread')
        for y in (6, 13):
            rims.ring(ring, 12, 9, y, y + 2, ALLOY, 'flange', lining=False)
    else:
        radius = (10, 9, 12, 9, 10, 11, 8)[v]
        rims.ring(ring, radius, 4, bottom, top, IRON, 'tread')
        if v == 4:
            teeth = Horizontal(b, (bottom + top) / 2)
            for i in range(8):
                gear.tooth(teeth, i, IRON, top - bottom, 1)
    return top


def draw(b, v):
    y = bearing(b, v)
    deck = ALLOY if v in (0, 2, 3, 6) else ORANGE

    def plate(x, z, width, depth):
        b.box(x, y, z, width, 3, depth, deck)

    if v == 0:
        plate(0, 0, 33, 9)
        sites = [(-12, 0), (12, 0)]
    elif v in (1, 4):
        # Gear teeth remain visible beyond the compact square table.
        w = 21 if v == 1 else 17
        plate(0, 0, w, w)
        sites = [(x, z) for x in (-6, 6) for z in (-6, 6)]
    elif v == 2:
        plate(0, 0, 33, 9)
        for s in (-1, 1):
            plate(0, s * 10.5, 9, 12)
        sites = [(0, 0), (-12, 0), (12, 0), (0, -12), (0, 12)]
    elif v == 3:
        for z in (-6, 6):
            plate(0, z, 33, 7)
        plate(0, 0, 9, 5)
        sites = [(x, z) for x in (-12, 0, 12) for z in (-6, 6)]
    elif v == 5:
        # An open load ring exposes the recessed centre. The four studs
        # land on the flats, away from the inner and outer seams.
        rims.ring(Horizontal(b), 16, 8, y, y + 3, deck)
        sites = [(0, 12), (12, 0), (0, -12), (-12, 0)]
    elif v == 6:
        for x in (-12, 12):
            plate(x, 0, 9, 21)
        plate(0, 0, 15, 9)
        sites = [(x, z) for x in (-12, 12) for z in (-6, 6)]
    else:
        plate(0, 0, 21, 9)
        sites = [(-6, 0), (6, 0)]
    for x, z in sites:
        b.stud(x, y + 3, z)
