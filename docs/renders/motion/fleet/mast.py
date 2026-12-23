"""Hydraulic lift uprights, with the fork carriage partway up the guides.

Central or paired side cylinders and sliding inner rails
https://cdn.toyota-forklifts.eu/guides/mast-guide/
Carriage plates and direct hydraulic lift
https://www.osha.gov/etools/powered-industrial-trucks/types-fundamentals/parts/mast-hydraulic-lift
"""
from materials import ALLOY, IRON, ORANGE, RUBBER

BASE = 'loose'
EYE = (55, 34, 100)
NAMES = ('Centre ram', 'Side rams', 'Low profile', 'Wide view',
         'Single post', 'Solid carriage', 'Inner rails', 'High lift')


def draw(b, v, height=72):
    """Place the fork at (0, 10, 9) against the two orange crossbars."""
    assert height >= 60 and height % 12 == 0
    top = height + {2: -18, 7: 18}.get(v, 0)
    b.limits = (100, 100, top+44)
    span = (18, 22, 16, 24, 0, 18, 18, 18)[v]
    width = max(32, 2*span+8)
    rails = (-span, span) if span else (0,)
    cylinders = {1: (-13, 13), 3: (-16, 16), 4: (-10, 10),
                 7: (-8, 8)}.get(v, (0,))

    b.box(0, 0, 0, width, 4, 12, ORANGE)
    b.box(0, top-4, -2 if v == 6 else 0, width if span else 14, 4, 4 if v == 6 else 8, IRON)
    for x in rails:
        rail = 6 if span else 12
        b.box(x, 4, 0, rail, top-8, 8, IRON)
        b.box(x, 4, 5, rail-2, top-8, 2, ALLOY)
    if v == 6:
        # The second frame runs inside the fixed pair, forward of the cap.
        for x in (-12, 12):
            b.box(x, 14, 4, 6, top-6, 4, IRON)
            b.box(x, 14, 1, 6, top-18, 2, ALLOY)
        b.box(0, top+8, 4, 30, 4, 4, IRON)

    for x in cylinders:
        size = 8 if x == 0 else 6
        b.box(x, 4, 0, size, 15, 8, ALLOY if v==1 else IRON)
        b.box(x, 19, 0, size, 2, 8, RUBBER)
        b.box(x, 21, 0, size-2, 5, 4, ALLOY)
        b.box(x, 26, 2, size, 4, 8, IRON)

    if v == 5:
        b.box(0, 14, 7.5, width, 16, 3, ORANGE)
    else:
        for y in (14, 26):
            b.box(0, y, 7.5, width, 4, 3, ORANGE)
        for x in rails:
            b.box(x, 18, 7.5, 6 if span else 12, 8, 3, IRON)
