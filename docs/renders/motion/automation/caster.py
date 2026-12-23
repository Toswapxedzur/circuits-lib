"""A trailing wheel under a swivel race, with a stud plate or post.

Blickle shows the offset between fork pivot and axle, and the wheel brake.
https://www.blickle.com/guide/basic-information-definitions
Twin-wheel and plate fittings
https://www.blickle.com/wheels-castors/standard-range/light-duty-castors/light-duty-castors-vpa-series
"""
import rims
from materials import ALLOY, CHALK, IRON, ORANGE, RUBBER

BASE = 'loose'
EYE = (62, 40, 100)
NAMES = ('Trailing fork', 'Twin wheels', 'Wide roller', 'Side arm',
         'Post mount', 'Wheel lock', 'Cross plate', 'Square fork')


class Race:
    def __init__(self, b):
        self.b = b

    def quad(self, points, sprite):
        self.b.quad([[x - 5, z, 20 - y] for x, y, z in points], sprite)


def wheel(b, z, half, radius, rim, material):
    first = len(b.data['quads'])
    rims.ring(b, radius, rim, -half, half, RUBBER, 'rubber', 1, lining=False)
    for k in range(8):
        rims.wall(b, k, rim, half, half-1, RUBBER)
        rims.wall(b, k, rim, 1-half, -half, RUBBER)
    rims.ring(b, rim, 3, 1-half, half-1, material, 'flange', skin=False, lining=False)
    for face in b.data['quads'][first:]:
        for p in face['corners']:
            p[2] += z
    b.box(0, 17, z, 6, 6, 2*half-2, material)


def cheek(b, z, depth, metal):
    # The 5:12 offset keeps the distance between pins exactly 13 pixels.
    # Rotate the entire cheek, including its six planar texture grids.
    first = len(b.data['quads'])
    b.blade(0, 17, z, 6, 15, depth, metal, 0,
            south=['544432']*3 + ['655543']*3 + ['544432']*8 + ['433321'])
    for face in b.data['quads'][first:]:
        for p in face['corners']:
            x, y = p[0], p[1]-20
            p[:2] = [(12*x-5*y)/13, 20+(5*x+12*y)/13]


def draw(b, v):
    twin = v == 1
    half = (4, 3, 6, 4, 3, 4, 4, 4)[v]
    radius = (9, 8, 8, 9, 8, 9, 10, 9)[v]
    for z in (-6, 6) if twin else (0,):
        wheel(b, z, half, radius, 7 if radius == 10 else 6,
              CHALK if v in (1, 3, 4, 7) else ALLOY)

    # Each end of the fixed pin has a shoulder and a visible bolt head.
    for s in (-1, 1):
        if twin:
            if s > 0:
                cheek(b, 0, 4, IRON)
            b.box(0, 18, s*3, 4, 4, 2, IRON)
            top = 8
        elif v == 3 and s > 0:
            top = half-1
        else:
            top = half+3
            b.box(0, 18, s*half, 4, 4, 2, IRON)
            if v == 7:
                b.box(0, 17, s*(half+2), 6, 14, 2, ALLOY)
            else:
                cheek(b, s*(half+2), 2, IRON if v in (2, 5) else ALLOY)
        b.box(0, 18, s*(top+1), 4, 4, 2, IRON,
              south='5443 4332 4332 3221')
        b.box(0, 19, s*(top+2.5), 2, 2, 1, ALLOY, south='64 42')

    if v == 5:
        # A shoe hovers just above the tyre under the free end of the locking tab.
        b.box(6, 31, 0, 14, 2, 6, IRON)
        b.box(1, 30, 0, 4, 1, 6, ALLOY)
        b.box(10, 33, 0, 6, 1, 8, RUBBER, up=['544344']*8)

    # The fork rotates as one beneath the stationary orange mount.
    if v == 7:
        b.box(-2, 31, 0, 14, 3, 16, ALLOY)
    else:
        b.box(-5, 31, 0, 8, 3, 8 if twin else 2*half+8, IRON if v in (1, 2, 5) else ALLOY)
    rims.ring(Race(b), 5, 3, 34, 36, IRON, 'flange', lining=False)
    b.box(-5, 34, 0, 6, 2, 6, IRON)
    if v == 4:
        b.box(-5, 36, 0, 6, 8, 6, ORANGE)
    else:
        width = 21 if v in (0, 5, 7) else 9
        depth = 21 if v == 6 else 9
        b.box(-5, 36, 0, width, 2, depth, ORANGE)
        for x in (-6, 6) if width == 21 else (0,):
            for z in (-6, 6) if depth == 21 else (0,):
                b.stud(x-5, 38, z)
