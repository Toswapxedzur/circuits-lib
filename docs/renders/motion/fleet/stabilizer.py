"""Flight computer with a forward mark, processor and keyed edge connectors.
The Holybro Kakute has a gyro, UARTs, USB and two pluggable ESC ports.
https://holybro.com/products/kakute-h7
https://docs.holybro.com/autopilot/kakute-h7-v1-v2-mini/kakute-h7-v1/pinout
Here the rear corner snaps supply power and the front two carry the serial bus.
"""
from materials import ALLOY, CHALK, IRON, RUBBER

BASE = 'corners:violet'
EYE = (34, 112, 100)
NAMES = ('Twin ports', 'Pin rails', 'Side plugs', 'Soft mount',
         'USB edge', 'Shielded', 'Stacked', 'Sealed')
ARROW = ('...w... ..www.. .wwwww. wwwwwww ..www.. ..www.. ..www..', {'w': 'F5FCFF'})
PORT = ('6555555 4pgpgp4 4333333', {'p': 'FEB643', 'g': '293040'})
SIDE_PORT = ('654 5p3 5g3 5p3 5g3 5p3 543', PORT[1])


def draw(b, v):
    depth = (17, 15, 17, 19, 17, 15, 17, 19)[v]
    edge = (depth-3)/2
    pcb = ('green', 'blue', 'black', 'green', 'black', 'blue', 'green', IRON)[v]
    y = 4
    if v in (3, 6):
        if v == 6:
            b.box(0, y, 0, 17, 1, depth, RUBBER)
            y += 1
        for x in (-7, 7):
            for z in (-edge, edge):
                b.box(x, y, z, 3, 3, 3, RUBBER if v == 3 else ALLOY)
        y += 3
    b.box(0, y, 0, 17, 1, depth, pcb)
    y += 1
    if v == 7:
        b.box(0, y, 0, 17, 4, depth, RUBBER)
        y += 4

    # The forward arrow remains visible on exposed, shielded and cased units.
    if v in (3, 5, 7):
        b.box(0, y, 0, 9, 1, 9, ALLOY if v == 5 else IRON)
    b.box(0, y+int(v in (3, 5, 7)), 0, 7, 1 if v in (5, 7) else 2, 7,
          RUBBER, up=ARROW)
    for side in (-1, 1):
        x = 6*side
        if v in (2, 4):
            b.box(x, y, 0, 3, 3, 7, CHALK, up=SIDE_PORT)
        elif v == 1:
            b.box(x, y, 0, 3, 1, 11, RUBBER)
            for z in (-4, -2, 0, 2, 4):
                b.box(x, y+1, z, 1, 3, 1, 'gold')
        elif v != 7:
            for z in (-3, 0, 3):
                b.box(x+side, y, z, 2, 1, 2, 'gold')

        z = side*edge
        if v == 4 and side == 1:
            b.box(0, y, z, 7, 3, 4, ALLOY, south='6555554 3000003 3222222')
        elif v == 2 or (v == 3 and side == -1):
            b.box(0, y, z, 5, 1, 3, IRON, up='55554 42223 43332')
        elif v == 6:
            for a in (-4, 4):
                b.box(a, y, z, 7, 3, 3, CHALK, up=PORT)
        else:
            b.box(0, y, z, 7, 2 if v == 7 else 3, 3, CHALK, up=PORT)
