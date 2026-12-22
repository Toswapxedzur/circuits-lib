"""Engaged shaft clutches. Opposed jaws, friction pads and stacked plates.

https://www.machinedesign.com/automation-iiot/article/21829281/stop-and-go
https://www.machinedesign.com/automation-iiot/article/21828757/on-again-off-again
"""
import rims
from materials import ALLOY, IRON, RUBBER
from universal import socket

BASE = 'loose'
EYE = (96, 52, 68)
NAMES = ('Single plate', 'Two jaws', 'Disc pack', 'Four pads',
         'Sliding jaw', 'Shift groove', 'Four dogs', 'Open basket')


def cardinal(b, r, z, length, width, depth, mat):
    for s in (-1, 1):
        b.box(s*r, 20-width/2, z, length, width, depth, mat)
        b.box(0, 20+s*r-length/2, z, width, length, depth, mat)


def plate(b, z0, z1, radius, mat, open_web=False):
    """Land four square arms exactly on the flats of the inner octagon."""
    z = (z0+z1)/2
    depth = z1-z0
    inner = 8 if open_web else 6
    b.box(0, 16, z, 8, 8, depth, mat)
    cardinal(b, (4+inner)/2, z, inner-4, 4, depth, mat)
    rims.ring(b, radius, inner, z0, z1, mat, 'flange')


def jaws(b, v):
    # The pilot keeps the two sides centred. The dogs transmit torque
    # along common side faces and let go when the plates move apart.
    b.box(0, 18, 0, 4, 4, 6, IRON)
    for s in (-1, 1):
        mat = ALLOY if s > 0 else IRON
        if v == 4:
            b.box(0, 14, 4*s, 12, 12, 2, mat)
            b.box(-4*s, 14, s*.5, 4, 12, 5, mat)
            b.box(0, 18-s*4, s*.5, 4, 4, 5, mat)
        else:
            plate(b, 4*s-1, 4*s+1, 10, mat)
            for t in (-1, 1):
                if v == 1:
                    if s < 0:
                        b.box(t*6, 15, -.5, 4, 10, 5, mat)
                    else:
                        b.box(0, 18+t*6, .5, 8, 4, 5, mat)
                else:
                    b.box(t*7, 18.5+t*s*1.5, s*.5, 4, 3, 5, mat)
                    b.box(-s*t*1.5, 18+t*7, s*.5, 3, 4, 5, mat)


def draw(b, v):
    stop = (4, 5, 6, 5, 5, 4, 5, 6)[v]
    for s in (-1, 1):
        socket(b, s*stop, s, 6, IRON if s > 0 else ALLOY)
    if v in (1, 4, 6):
        jaws(b, v)
    elif v == 2:
        # Two broad backing plates, two thin steels and three linings.
        for s in (-1, 1):
            plate(b, 5*s-1, 5*s+1, 9, ALLOY)
            plate(b, 2*s-1, 2*s+1, 9, IRON)
        for z0, z1 in ((-4, -3), (-1, 1), (3, 4)):
            plate(b, z0, z1, 8, RUBBER)
    elif v == 3:
        plate(b, -5, -2, 11, IRON)
        plate(b, 2, 5, 11, ALLOY, open_web=True)
        cardinal(b, 8, 0, 4, 6, 4, RUBBER)
        b.box(0, 18, 0, 4, 4, 4, IRON)
    elif v == 7:
        # Four arms continue past the stack to pick up its outer rails.
        b.box(0, 16, -5, 8, 8, 2, IRON)
        cardinal(b, 8, -5, 8, 6, 2, IRON)
        plate(b, 4, 6, 9, ALLOY)
        plate(b, -2, 2, 10, IRON)
        for s in (-1, 1):
            plate(b, 3*s-1, 3*s+1, 9, RUBBER)
        cardinal(b, 11, .5, 2, 4, 9, ALLOY)
    else:
        plate(b, -4, -1, 10, IRON)
        plate(b, -1, 1, 9, RUBBER)
        plate(b, 1, 4, 10 if v == 0 else 8, ALLOY)
        if v == 5:
            # One flange on the input sleeve leaves a selector groove.
            cardinal(b, 5, 8, 2, 4, 2, ALLOY)
            rims.ring(b, 8, 6, 7, 9, ALLOY, 'flange')
