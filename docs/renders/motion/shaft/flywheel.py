"""Flywheel castings with a thick outer rim and a recessed web."""
from math import ceil, cos, pi, sin
import rims
from centres import web
from gear import BRASS
from materials import ALLOY, IRON
from socket_art import seat

NAMES = ('Iron cross', 'Brass disc', 'Six spokes', 'Four windows',
         'Eight spokes', 'Wide X', 'Five spokes', 'Deep dish')

# Radial rim thickness, axial width, rim metal, centre metal, web, spoke width.
# A 32 px example scales the proportions of the Martin Model 2" straight
# casting to roughly 4 px radial thickness and 9 px axial width.
PROFILES = (
    (4,  9, IRON,  IRON,  4,         4),
    (4,  7, BRASS, BRASS, 'disc',    0),
    (3,  7, ALLOY, IRON,  6,         3),
    (4,  8, IRON,  ALLOY, 'windows', 0),
    (3,  6, IRON,  ALLOY, 8,         2),
    (6, 11, IRON,  IRON,  'x',       4),
    (4,  9, BRASS, BRASS, 5,         3),
    (5, 12, ALLOY, IRON,  'dish',    0),
)


def spoke(b, k, start, stop, width, metal):
    """Turn the entire rectangular section and its pixel grid about the shaft."""
    length = stop - start
    z = 1.5
    flat = round(k) % 8
    def face(coords, rows):
        rims.panel(b, [rims.pt(k, *p) for p in coords], metal, rows)

    for sign in (-1, 1):
        u = sign * width / 2
        a, c = (start, stop) if sign < 0 else (stop, start)
        shade = (2, 4, 5, 5, 4, 2, 1, 1)[(flat + 2 * sign) % 8]
        face([(u, a, -z), (u, c, -z), (u, c, z), (u, a, z)],
             [[shade] * length] * 3)
        order = sign if flat in (2, 3, 4, 5) else -sign
        row = ([5] + [4] * (width - 2) + [3])[::order]
        face([(-u, stop, sign*z), (u, stop, sign*z),
              (u, start, sign*z), (-u, start, sign*z)], [row] * length)


def draw(b, v, radius=16):
    thickness, depth, rim, metal, mode, width = PROFILES[v]
    seat(b)
    inner = radius - thickness
    assert inner > 6
    rims.ring(b, radius, inner, -depth/2, depth/2, rim, 'flange')
    if mode == 'windows':
        web(b, inner, 3, mode, metal)
        return
    if mode in ('disc', 'dish'):
        # The shallow brass face is uninterrupted. The deeper casting leaves
        # a raised boss at the socket and a thin web between boss and rim.
        if mode == 'disc':
            rims.ring(b, inner, 3, -2, 2, metal, 'flange', skin=False)
        else:
            rims.ring(b, 6, 3, -2, 2, metal, 'flange')
            rims.ring(b, inner, 6, -1, 1, metal, 'flange', skin=False, lining=False)
        return

    rims.ring(b, 6, 3, -2, 2, metal, 'flange')
    count = 4 if mode == 'x' else mode
    for i in range(count):
        k = 8*i/count + int(mode == 'x')
        # On angled runs bury both ends inside the castings. The spoke is
        # thinner than either casting so the faces cannot overlap visibly.
        if k.is_integer():
            spoke(b, k, 6, inner, width, metal)
        else:
            angle = abs(k - round(k)) * pi / 4
            stop = ceil((inner + width/2 * sin(angle)) / cos(angle))
            spoke(b, k, 5, stop, width, metal)
