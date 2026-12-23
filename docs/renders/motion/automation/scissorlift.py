"""Paired crossed arms with a common centre shaft and sliding right ends.

Base, platform, shafts and stacked scissors
https://www.edmolift.com/en/knowledge-base/product-insights/what-is-a-lift-table
Guard rails, rollers, rotating tops and trolley bases
https://www.edmolift.com/en/lift-tables-and-lifting-solutions/lift-tables-single-scissor
Pallet forks
https://www.edmolift.com/en/lift-tables-and-lifting-solutions/lift-tables-low-profile
Vertical and tandem arrangements
https://www.edmolift.com/custom/files/17BF7264A0AFFA9A54F843794D3B5B94.pdf#page=32
"""
import rims
from materials import ALLOY, IRON, ORANGE, RUBBER

BASE = 'loose'
EYE = (36, 36, 100)
NAMES = ('Flat table', 'Two stages', 'Pallet fork', 'Roller bed',
         'Mobile base', 'Guard rails', 'Turntable', 'Tandem')


def link(b, x, y, z, size, slope):
    """Rotate a whole 5:4:3 rectangular link in XY, preserving every texel."""
    length = 5*size+4
    start = len(b.data['quads'])
    mat = IRON if slope < 0 else ALLOY
    b.blade(0, -2, z, length, 4, 2, mat, 0,
            south=[s*length for s in '5432'])
    faces = b.data['quads'][start:]
    for face in faces:
        for p in face['corners']:
            u, v, _ = p
            p[0] = x+(4*u-3*slope*v)/5
            p[1] = y+(3*slope*u+4*v)/5
    points = {tuple(p) for f in faces for p in f['corners']}
    assert len(points)==8
    for side in (-1, 1):
        pin = (x + side*size*2, y + side*slope*size*1.5, z)
        assert min(sum((u-v)**2 for u,v in zip(pin,p)) for p in points) < 9.001


def lift(b, x, size, count):
    # A two-pixel end past each axis leaves 3 - 2*(4+3)/5 px below
    # the platform. Each pair of diagonals occupies separate depth planes.
    rise = 3*size
    high = 5+count*rise
    for stage in range(count):
        mid = 5+rise*(stage+.5)
        b.box(x, mid-1, 0, 2, 2, 8, IRON)
        for s in (-1, 1):
            for slope in (-1, 1):
                link(b, x, mid, s*(6+slope), size, slope)
            b.box(x, mid-2, s*8.5, 4, 4, 1, ORANGE,
                  south='6554 5223 4223 3322')
    for side in (-1, 1):
        end = x+side*2*size
        for i in range(count+1):
            y = 5+i*rise
            if i not in (0, count):
                # Both links meet on a through shaft between stacked stages.
                b.box(end, y-1, 0, 2, 2, 8, IRON)
                for s in (-1, 1):
                    b.box(end, y-1, s*8.5, 2, 2, 1, ORANGE)
                continue
            for s in (-1, 1):
                # A short axle bridges the empty outer lane at an inner end.
                if side == (1 if i == 0 else -1):
                    b.box(end, y-1, s*7, 2, 2, 2, IRON)
                width = 8 if side > 0 else 4
                bottom = 2 if i == 0 else high-2
                slot = ['3'*width]*5
                if side > 0:
                    offset = 1 if i == 0 else 2
                    slot[offset:offset+2] = ['31111113']*2
                b.box(end, bottom, s*9, width, 5, 2, IRON, south=slot)
                b.box(end, y-1, s*10.5, 2, 2, 1, ALLOY)
    return high+3


def draw(b, v, size=6):
    """Size sets the length of each diagonal in units of five pixels."""
    assert size >= 6 and size % 2 == 0
    short = size-2
    width = 8*short+18 if v == 7 else 4*size+10
    b.box(0, 0, 0, width, 2, 20, ORANGE)
    if v == 7:
        for x in (-2*short-4, 2*short+4):
            deck = lift(b, x, short, 1)
    else:
        deck = lift(b, 0, short if v == 1 else size, 2 if v == 1 else 1)

    if v == 2:
        for z in (-8, 8):
            b.box(0, deck, z, width, 2, 8, ALLOY)
        b.box(3-width//2, deck, 0, 6, 2, 8, ALLOY)
        return
    if v == 3:
        for z in (-9, 9):
            b.box(0, deck, z, width, 3, 4, IRON)
        for x in range(3-width//2, width//2-2, 4):
            b.box(x, deck+1, 0, 3, 3, 14, ALLOY, up=['563']*14)
        return

    b.box(0, deck, 0, width, 2, 22, ALLOY)
    top = deck+2
    if v == 4:
        # A tow eye and four small octagonal rollers for a mobile lift.
        end = -width//2
        for side in (-1, 1):
            b.box(end-4, 0, side*4, 8, 2, 2, ORANGE)
        b.box(end-7, 0, 0, 2, 2, 6, ORANGE)
        for x in (-2*size, 2*size):
            b.box(x, -7, 0, 4, 7, 11, IRON)
            for z in (-7, 7):
                first = len(b.data['quads'])
                rims.ring(b, 5, 3, z-2, z+2, RUBBER, 'rubber', lining=False)
                for face in b.data['quads'][first:]:
                    for p in face['corners']:
                        p[0] += x
                        p[1] -= 26
                b.box(x, -9, z, 6, 6, 3, ALLOY, south='544443 433332 432232 432232 433332 322221')
    elif v == 5:
        for z in (-10, 10):
            for x in (1-width//2, width//2-1):
                b.box(x, top, z, 2, 8, 2, IRON)
            b.box(0, top+8, z, width, 2, 2, ORANGE)
    elif v == 6:
        b.box(0, top, 0, 12, 2, 12, IRON)
        b.blade(0, top+2, 0, 18, 2, 18, ORANGE, 24)
