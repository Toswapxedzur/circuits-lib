"""Tug hitches facing +X. The vertical post passes through a trailer eye.

Electrodrive's upright and inverted studs and height-adjustable pin mounts
https://electrodrive.com/products/hitching-accessories/hitches-for-tugs.aspx
Walterscheid's automatic clevis with an enclosed pin above the jaws
https://www.walterscheid.com/en/products/hitches/bolt-hitches/series-ku2000/walterscheid-coupling-clevis-type-in2000-293nb-8004184.html
"""
from materials import ALLOY, IRON, ORANGE

BASE = 'loose'
EYE = (54, 34, 100)
NAMES = ('Upright pin', 'Clevis', 'Inverted pin', 'Cross plate',
         'Receiver tube', 'Drop hitch', 'Under deck', 'Automatic jaw')


def draw(b, v):
    # The coupling axis is X=Z=0. Keep the throat clear from Y=-2 to 4
    # for the two-pixel eye on lift 40E and the separate trailer tongues.
    if v in (0, 2):
        y = -4 if v == 0 else 4
        b.box(-10, y, 0, 4, 2, 14, ORANGE)
        b.box(-2, y, 0, 12, 2, 8, IRON)
        b.box(0, -2, 0, 4, 6, 4, ALLOY)
        return

    # The shaft is keyed to the jaws. Only the larger eye rotates.
    for y in (-4, 4):
        b.box(-5, y, 0, 6, 2, 8, IRON)
        for side in (-1, 1):
            b.box(1, y, 3*side, 6, 2, 2, IRON)
        b.box(3, y, 0, 2, 2, 4, IRON)
    b.box(0, -5, 0, 4, 11, 4, ALLOY, south=['6543']*11)
    if v == 7:
        b.box(-1, 6, 0, 8, 5, 8, IRON)
        b.box(0, 11, 0, 4, 2, 4, ALLOY)
        b.box(0, 13, 0, 6, 1, 6, ORANGE)
    else:
        b.box(0, 6, 0, 6, 2, 6, ALLOY,
              up='655554 544443 544443 544443 544443 433332')

    if v == 4:
        b.box(-9, -4, 0, 2, 10, 8, IRON)
        b.box(-13, -1, 0, 6, 4, 4, ALLOY)
        b.box(-20, -3, 0, 8, 8, 8, ORANGE)
    elif v == 5:
        b.box(-10, -4, 0, 4, 16, 8, IRON)
        b.box(-16, 8, 0, 8, 4, 8, ORANGE)
    elif v == 6:
        b.box(-10, -4, 0, 4, 10, 8, IRON)
        b.box(-14, 6, 0, 12, 2, 12, ORANGE)
        b.stud(-14, 8, 0)
    else:
        b.box(-10, -4, 0, 4, 10, 18 if v == 3 else 8, ORANGE)
        if v == 3:
            for z in (-6, 6):
                b.box(-7.5, -1, z, 1, 4, 4, ALLOY)
