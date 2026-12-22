"""Stationary through-shaft bearings on the caller's orange BC3b strip.

REV 15 mm pillow blocks informed the thin nylon web and flanged insert.
https://www.revrobotics.com/15mm-Pillow-Blocks/
SKF's SNL housing shows the cap joint, bolts and wide cast mounting feet.
https://www.skf.com/uk/products/mounted-bearings/bearing-housings/split-pillow-block-housings-snl-30-31-32-series/std-housing-design
"""
from materials import ALLOY, ORANGE, IRON, RUBBER, CHALK

NAMES = ('Cast arch', 'Nylon web', 'Split cap', 'Steel strap',
         'Four bolts', 'Pedestal', 'Pivot fork', 'Twin plates')


def sleeve(b, metal=ALLOY, depth=9):
    # A square lip with the light catching its upper left edge. The 6x6
    # opening clears the 4x4 shaft even with its corners at the midpoints.
    b.box(0, 19, 0, 10, 2, depth, metal,
          south='6655554443 5544433332', north='6655554443 5544433332',
          down=['1111111222'] * depth)
    b.box(0, 11, 0, 10, 2, depth, metal,
          south='3332222344 2222333445', north='3332222344 2222333445',
          up=['2222333333'] * depth)
    light = '65 54 54 43 43 33'
    shadow = '32 32 22 23 33 44'
    b.box(-4, 13, 0, 2, 6, depth, metal, south=light, north=shadow)
    b.box(4, 13, 0, 2, 6, depth, metal, south=shadow, north=light)


def draw(b, v):
    sides = (-1, 1)
    if v == 0:
        # Arch casting with two short hold-down lugs and a turned lip.
        sleeve(b)
        b.box(0, 4, 0, 19, 2, 7, ORANGE)
        b.box(0, 6, 0, 14, 5, 5, ORANGE)
        for s in sides:
            b.box(6*s, 11, 0, 2, 9, 5, ORANGE)
            b.box(5.5*s, 20, 0, 1, 1, 5, ORANGE)
            b.box(8.5*s, 6, 0, 2, 1, 2, IRON, up='64 32')
        b.box(0, 21, 0, 10, 1, 5, ORANGE, south='5554444333')
        b.box(0, 22, 0, 6, 1, 5, ORANGE, south='655543')

    elif v == 1:
        # Thin web with a press-in polymer bushing and flared root.
        sleeve(b, CHALK, 7)
        b.box(0, 4, 0, 18, 2, 7, ORANGE)
        b.box(0, 6, 0, 10, 5, 3, RUBBER)
        for s in sides:
            b.box(6*s, 6, 0, 2, 14, 3, RUBBER)
            b.box(8*s, 6, 0, 2, 2, 3, RUBBER)
        b.box(0, 21, 0, 10, 2, 3, RUBBER)

    elif v == 2:
        # Horizontal joint with a bolt on each end of the removable cap.
        sleeve(b)
        b.box(0, 4, 0, 16, 3, 7, ORANGE)
        b.box(0, 7, 0, 14, 4, 7, IRON)
        for s in sides:
            b.box(6*s, 11, 0, 2, 3, 7, IRON)
            b.box(7.5*s, 14, 0, 5, 2, 7, IRON, south='33333 11111')
            b.box(7.5*s, 16, 0, 5, 2, 7, IRON, south='54444 33333')
            b.box(6*s, 18, 0, 2, 3, 7, IRON)
            b.box(8.5*s, 18, 0, 3, 2, 3, ALLOY, up='654 513 433')
        b.box(0, 21, 0, 12, 2, 7, IRON)

    elif v == 3:
        # A folded steel strap clamps a dark insert over two separate feet.
        sleeve(b, RUBBER, 7)
        for s in sides:
            b.box(6*s, 4, 0, 6, 3, 7, ORANGE)
            b.box(6*s, 7, 0, 2, 14, 5, ALLOY)
            b.box(8*s, 7, 0, 2, 1, 5, ALLOY)
            b.box(8*s, 8, 0, 2, 1, 2, IRON, up='54 32')
        b.box(0, 21, 0, 14, 2, 5, ALLOY)

    elif v == 4:
        # Four square fasteners secure a broad flange to its upright plate.
        sleeve(b)
        b.box(0, 4, 0, 18, 3, 7, ORANGE)
        b.box(0, 7, 0, 16, 4, 5, IRON)
        for s in sides:
            b.box(6.5*s, 11, 0, 3, 10, 5, IRON)
            for y in (10, 20):
                b.box(6*s, y, 3, 2, 2, 1, ALLOY, south='65 32')
        b.box(0, 21, 0, 16, 3, 5, IRON)

    elif v == 5:
        # Solid pedestal and narrow neck under a square self-lubricating bush.
        sleeve(b, CHALK, 9)
        b.box(0, 4, 0, 14, 2, 7, ORANGE)
        b.box(0, 6, 0, 6, 3, 5, ORANGE)
        b.box(0, 9, 0, 10, 2, 7, ORANGE)

    elif v == 6:
        # Short side pins carry the cartridge between two fork arms.
        sleeve(b, IRON, 9)
        b.box(0, 4, 0, 18, 2, 7, ORANGE)
        for s in sides:
            b.box(7.5*s, 6, 0, 3, 13, 5, ORANGE)
            b.box(5.5*s, 14, 0, 1, 4, 3, ALLOY)
            b.box(9.5*s, 14, 0, 1, 4, 3, ALLOY)

    else:
        # Two spaced sheet-metal cheeks share a long square bearing sleeve.
        sleeve(b, ALLOY, 9)
        for s in sides:
            b.box(0, 4, 2.5*s, 16, 2, 3, ORANGE)
            b.box(0, 6, 2.5*s, 10, 5, 2, IRON)
            for side in sides:
                b.box(6*side, 6, 2.5*s, 2, 15, 2, IRON)
            b.box(0, 21, 2.5*s, 14, 2, 2, IRON)
