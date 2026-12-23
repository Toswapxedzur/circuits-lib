"""Turnout drives with a sliding steel bar transverse to the running line.
The drive lug, second rod and double-ended slide follow these examples.
https://www.directtracksolutions.co.uk/mechanical-points-operating-equipment
https://www.signal-aspects.com/products/informationsheets/pointmachine.pdf

The track centre is 36 px ahead of the orange strip. The bar passes under
the near rail (Z 16.5) in the 6 px space between neighbouring sleepers.
"""
from materials import ALLOY, IRON, ORANGE, RUBBER

BASE = 'orange'
EYE = (85, 77, 92)
NAMES = ('Box drive', 'Twin rods', 'Solenoid', 'Side motor',
         'Double end', 'Fork link', 'Long case', 'Twin coils')


def slide(b, x, back, front, width=3):
    b.box(x, 5, (back+front)/2, width, 2, front-back, ALLOY,
          up=['653' if width == 3 else '64']*(front-back),
          east=['4'*(front-back), '2'*(front-back)])


def draw(b, v):
    # The square nose guides the rod. The end pin picks up the switch blade.
    if v == 1:
        for x in (-1.5, 1.5):
            b.box(x, 4, 5, 3, 4, 2, RUBBER)
            slide(b, x, 6, 21, 2)
        b.box(0, 5, 22, 5, 2, 2, IRON)
    else:
        b.box(0, 4, 5, 5, 4, 2, RUBBER)
        slide(b, 0, 6, 19 if v == 5 else 21)
        if v == 5:
            b.box(0, 5, 20, 6, 2, 2, IRON)
            for x in (-2, 2):
                slide(b, x, 21, 25, 2)
                b.box(x, 7, 24, 2, 2, 2, 'gold')
        else:
            b.box(0, 5, 23, 5, 2, 4, IRON)
    if v != 5:
        b.box(0, 7, 22 if v == 1 else 23, 2, 3, 2, 'gold', up='65 43')

    if v in (2, 7):
        # One bobbin or two opposed windings on a common plunger.
        b.box(0, 4, -3, 8, 1, 14, IRON)
        for z in (-9, 3):
            b.box(0, 5, z, 8, 7, 2, RUBBER)
        if v == 2:
            b.coil(0, 5, -3, 6, 6, 10, axis='z')
        else:
            b.box(0, 5, -3, 8, 7, 2, RUBBER)
            for z in (-6, 0):
                b.coil(0, 5, z, 6, 6, 4, axis='z')
    elif v == 3:
        # Transverse can on one side of a square reduction box.
        b.box(-3, 4, 0, 8, 9, 8, IRON)
        b.box(-3, 13, 0, 8, 1, 8, ORANGE)
        b.box(4, 5, 0, 6, 6, 6, ALLOY, up=[c*6 for c in '456543'])
        b.box(7.5, 5, 0, 1, 6, 6, RUBBER)
    else:
        width, depth, height = {
            0: (14, 9, 6), 1: (14, 12, 4), 4: (10, 8, 7),
            5: (12, 8, 5), 6: (7, 18, 4),
        }[v]
        z = 4-depth/2
        b.box(0, 4, z, width, height, depth, IRON)
        b.box(0, 4+height, z, width, 1, depth, ORANGE,
              up=['6'+'5'*(width-2)+'4']+['5'+'4'*(width-2)+'3']*(depth-2)
                 +['3'*width])
        if v == 4:
            b.box(0, 4, -5, 5, 4, 2, RUBBER)
            slide(b, 0, -13, -6)
            b.box(0, 7, -12, 2, 3, 2, 'gold')
