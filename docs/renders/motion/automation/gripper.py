"""Downward-facing grippers with two opposing fingers on a common slide.

SMC's MHL2 shows the wide-opening arrangement with exposed piston rods.
https://www.smcusa.com/products/pneumatic-actuators/grippers/parallel-2-finger-grippers/parallel-2-finger-grippers~20258
SCHUNK uses a long guide for carrying long fingers.
https://schunk.com/ca/en/gripping-systems/parallel-gripper/pfh/c/PGR_249
"""
from materials import ALLOY, IRON, ORANGE, RUBBER

BASE = 'loose'
EYE = (40, 34, 100)
NAMES = ('Flat jaws', 'Wide stroke', 'Fine tips', 'Step jaws',
         'Soft pads', 'Split forks', 'Lifting lips', 'Pipe jaws')


def draw(b, v):
    # A 6 × 6 post seats four pixels into the orange wrist.
    for s in (-1, 1):
        b.box(0, 12, 4*s, 10, 4, 2, ORANGE)
        b.box(4*s, 12, 0, 2, 4, 6, ORANGE)
    x = (10, 15, 7, 11, 10, 11, 12, 11)[v]
    if v == 1:
        b.box(0, 4, 0, 14, 8, 10, ORANGE)
        for s in (-1, 1):
            for y in (5, 9):
                b.box(s*10, y, 0, 6, 2, 4, ALLOY, south='655544 433332')
            b.box(s*x, 2, 0, 4, 10, 8, IRON)
    else:
        width = 2*x+6
        b.box(0, 7, 0, width, 5, 10, ORANGE,
              south=['6'+'5'*(width-2)+'4']+['4'+'3'*(width-2)+'2']*3+['2'*width])
        b.box(0, 5, 0, width-2, 2, 6, ALLOY)
        for s in (-1, 1):
            b.box(s*x, 2, 0, 6, 3, 8, IRON)

    # The inner faces stay parallel. Only the two carriages move.
    for s in (-1, 1):
        if v in (0, 1):
            b.box(s*x, -10, 0, 4, 12, 8, ALLOY)
            b.box(s*(x-3), -10, 0, 2, 10, 8, RUBBER)
        elif v == 2:
            b.box(s*x, -5, 0, 4, 7, 6, ALLOY)
            b.box(s*(x-1), -13, 0, 2, 8, 4, ALLOY)
        elif v == 3:
            b.box(s*x, -11, 0, 4, 13, 6, ALLOY)
            b.box(s*(x-3), -11, 0, 2, 8, 6, IRON)
            b.box(s*(x-5), -11, 0, 2, 4, 6, IRON)
        elif v == 4:
            b.box(s*x, -9, 0, 4, 11, 6, ALLOY)
            b.box(s*(x-4), -10, 0, 4, 8, 12, RUBBER)
        elif v == 5:
            b.box(s*x, -1, 0, 4, 3, 12, ALLOY)
            for z in (-4, 4):
                b.box(s*x, -11, z, 4, 10, 4, ALLOY)
                b.box(s*(x-3), -11, z, 2, 6, 4, RUBBER)
        elif v == 6:
            b.box(s*x, -12, 0, 4, 14, 6, ALLOY)
            b.box(s*(x-5), -12, 0, 6, 3, 6, IRON)
        else:
            b.box(s*x, -11, 0, 4, 13, 8, ALLOY)
            for y in (-11, -3):
                b.box(s*(x-4), y, 0, 4, 3, 8, RUBBER)
            for y in (-8, -5):
                b.box(s*(x-3), y, 0, 2, 2, 8, RUBBER)
