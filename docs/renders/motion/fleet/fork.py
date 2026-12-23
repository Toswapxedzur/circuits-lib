"""Two upright shanks and flat steel blades, pointing along positive Z.

Fork heels and carriage mount
https://www.cascorp.com/us/en/ITA-Forks
Slim blades, reinforcement, pallet stops and backrest
https://www.cascorp.com/us/en/reachforks
"""
from materials import ALLOY, IRON, ORANGE

BASE = 'loose'
EYE = (94, 54, 76)
NAMES = ('Standard', 'Slim blades', 'Broad heels', 'Tall shanks',
         'Pallet stops', 'Low backrest', 'Load guard', 'Wide carriage')


def draw(b, v, length=56):
    """The last four pixels taper underneath, leaving a flat lifting face."""
    assert length >= 24 and length % 2 == 0
    width = (6, 4, 10, 6, 6, 6, 6, 8)[v]
    height = (24, 22, 24, 36, 24, 24, 24, 24)[v]
    frame = 48 if v in (6, 7) else 36
    for y in (4, 16):
        b.box(0, y, 2, frame, 4, 4, ORANGE)

    for x in (-12, 12):
        b.box(x, 0, 6, width, height, 4, IRON)
        if v == 4:
            b.box(x, 3, 10, width, 11, 4, IRON)
        run = length-4
        b.box(x, 0, 8+run/2, width, 3, run, ALLOY,
              east=[s*run for s in '432'], west=[s*run for s in '432'])
        b.box(x, 1, length+6, width-2, 2, 4, ALLOY)

    if v in (5, 6):
        guard = 14 if v == 5 else 24
        for x in (-frame//2+2, frame//2-2):
            b.box(x, 20, 2, 4, guard, 4, IRON)
        if v == 6:
            for x in (-7, 7):
                b.box(x, 20, 2, 2, guard, 2, IRON)
        b.box(0, 20+guard, 2, frame, 3, 4, IRON)
    if v == 7:
        for x in (-22, 22):
            b.box(x, 8, 2, 4, 8, 4, IRON)
