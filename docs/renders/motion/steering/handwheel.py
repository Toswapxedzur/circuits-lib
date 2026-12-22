"""Little-car steering wheels. The grip turns the common orange drive seat."""
from math import cos, radians, sin

import rims
from materials import ALLOY, CHALK, IRON, RUBBER
from socket_art import seat

WOOD = '452319 66331D 854323 A0592D BB733F DA9152 F2BC7B'

# Grip material and thickness, spoke finish and width, directions from +X.
WHEELS = (
    ('Classic T',   RUBBER, 3, ALLOY, 3, (0, 180, 270)),
    ('Two spoke',   CHALK,  3, IRON,  4, (0, 180)),
    ('Equal three', WOOD,   2, ALLOY, 2, (30, 150, 270)),
    ('Swept pair',  RUBBER, 4, ALLOY, 4, (210, 330)),
    ('Four spoke',  WOOD,   3, ALLOY, 2, (45, 135, 225, 315)),
    ('Lower fork',  RUBBER, 3, IRON,  2, (0, 180, 245, 295)),
    ('Single arm',  RUBBER, 3, IRON,  6, (270,)),
    ('Banjo',       CHALK,  2, ALLOY, 1, (0, 180, 270)),
)
NAMES = tuple(wheel[0] for wheel in WHEELS)


def spoke(b, angle, inner, mat, width, offset=0):
    # Both ends terminate inside thicker solids. The oblique ones extend
    # one pixel farther to reach the inner corner between two flats.
    start, end = 3, inner + (2 if angle % 45 else 1)
    length = end - start
    left, right = offset - width/2, offset + width/2
    a = radians(angle)
    along, across = sin(a) - cos(a), sin(a) + cos(a)
    light = 3 + round(along * .65)

    def panel(corners, rows):
        rims.panel(b, [rims.pt(angle/45, *p) for p in corners], mat, rows)

    for side in (-1, 1):
        u = left if side < 0 else right
        low, high = (start, end) if side < 0 else (end, start)
        shade = 2 + round(side * across)
        panel([(u, low, -1), (u, high, -1), (u, high, 1), (u, low, 1)],
              [[shade] * length, [shade + 1] * length])

    edge = round(across)
    row = [light] * width
    if width > 1:
        row[0] -= edge
        row[-1] += edge
    for z, first, last in ((1, left, right), (-1, right, left)):
        face = row if z > 0 else row[::-1]
        panel([(first, end, z), (last, end, z), (last, start, z), (first, start, z)],
              [face] * length)


def draw(b, v, radius=14):
    _, grip, thickness, metal, width, angles = WHEELS[v]
    inner = radius - thickness
    seat(b)
    style = 'rubber' if grip == RUBBER else 'flange'
    rims.ring(b, radius, inner, -2, 2, grip, style)
    for angle in angles:
        for offset in ((-1.5, 1.5) if v == 7 else (0,)):
            spoke(b, angle, inner, metal, width, offset)
