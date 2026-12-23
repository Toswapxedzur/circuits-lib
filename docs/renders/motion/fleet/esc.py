"""Brushless aircraft ESC. Rear supply pair, keyed throttle socket and three
front motor terminals follow the wiring of a FlyFun speed controller.
https://www.hobbywing.com/en/index.php/products/flyfun-series74.html
Each motor phase has an upper and a lower power switch under the cooling plate.
"""
from materials import ALLOY, CHALK, IRON, RUBBER

BASE = 'panel:violet'
EYE = (35, 97, 100)
NAMES = ('Open bridge', 'Short fins', 'Heat plate', 'Split sink',
         'Sleeved', 'Three tabs', 'Cross fins', 'Raised bridge')


def draw(b, v):
    # Each column ends in its own motor pad. Red and black identify the
    # supply pair, with the white three-pin throttle port between them.
    b.box(0, 4, -3.5, 17, 1, 13, 'green' if v in (0, 2, 5, 7) else RUBBER)
    for x, colour in ((-6, 'red'), (6, 'black')):
        b.box(x, 5, -8.5, 4, 2, 3, colour,
              up=('.... .gg. .gg.', {'g': 'FFCF65'}))
    b.box(0, 5, -8.5, 7, 5 if v in (1, 3, 6, 7) else 3, 3, CHALK,
          up=('6555555 4gpgpg4 4333333', {'p': '1B2636', 'g': 'EAA846'}))
    for x in (-6, 0, 6):
        b.box(x, 5, 2, 4, 1, 2, 'gold')
        for z in (-5.5, -1.5):
            b.box(x, 5, z, 4, 2, 3, RUBBER, up='6554 4443 4332')
        if v == 5:
            b.box(x, 7, -3, 4, 1, 8, 'copper')
        if v == 7:
            b.box(x, 7, -5.5, 4, 4, 2, ALLOY)
            b.box(x, 7, -1.5, 4, 1, 3, ALLOY)
    if v in (0, 5, 7):
        return
    if v == 3:
        for z in (-5.5, -1.5):
            b.box(0, 7, z, 16, 1, 3, IRON)
            for x in range(-7, 8, 2):
                b.box(x, 8, z, 1, 3, 3, ALLOY)
    elif v == 4:
        b.box(0, 7, -3, 17, 2, 8, 'blue')
        b.box(0, 9, -3, 11, 1, 6, ALLOY)
    else:
        metal = IRON if v == 6 else ALLOY
        b.box(0, 7, -3, 16, 1, 8, metal)
        if v == 1:
            for x in (-6, -3, 0, 3, 6):
                b.box(x, 8, -3, 2, 3, 8, metal)
        if v == 6:
            for z in (-6, -4, -2, 0):
                b.box(0, 8, z, 16, 4, 1, metal)
