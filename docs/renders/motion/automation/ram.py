"""Sliding rods shown partway out of their housings.

Inline and parallel motors, rear pivot
https://www.tolomatic.com/blog/motor-mounting-for-electric-linear-motion/
Clevis mounts
https://www.nookindustries.com/products/linear-actuators-rod-style/linear-actuator-clevis-to-clevis/
Tie rods and through rods
https://www.smcusa.com/products/pneumatic-actuators/linear-actuators/tie-rod~53621
Two pistons or a pair of guides driving a common plate
https://www.smc.eu/en-gb/products/guided-actuators~17136~nav
"""
from materials import ALLOY, IRON, ORANGE, RUBBER

BASE = 'loose'
EYE = (44, 34, 100)
NAMES = ('Single rod', 'Clevis', 'Tie rods', 'Push pad',
         'Parallel motor', 'Twin rods', 'Through rod', 'Guide rods')


def eye(b, x, z=0, depth=6):
    """A 4 px transverse hole for the same pin as the damper eye."""
    for s in (-1, 1):
        b.box(x, 3*s-1, z, 8, 2, depth, ORANGE)
        b.box(x+3*s, -2, z, 2, 4, depth, ORANGE)


def rod(b, start, length, y=0, width=4):
    # A narrow dark seal and an uninterrupted highlight on the polished rod.
    shades = '4632' if width == 4 else '52'
    b.box(start+length/2, y-width//2, 0, length, width, width, ALLOY,
          south=[s*length for s in shades], up=[s*length for s in shades])


def draw(b, v, stroke=12):
    """Lengthen the barrel and exposed rod together. Fittings stay fixed."""
    assert stroke >= 8 and stroke % 2 == 0
    rear = -stroke-5
    guided = v in (5, 7)
    height = 18 if guided else 12
    # End plates sit flush against the barrel. Tie rods are clear of its sides.
    for x in (rear+1, -1):
        b.box(x, -height//2, 0, 2, height, 12, IRON)
    size = 8 if v == 2 else 10
    h = 16 if guided else size
    length = -rear-4
    b.box(rear/2, -h//2, 0, length, h, size, ALLOY,
          south=[s*length for s in '54'+'3'*(h-4)+'22'])
    if v == 2:
        for y in (-6, 4):
            for z in (-5, 5):
                b.box(rear/2, y, z, length, 2, 2, IRON)
    if v == 4:
        # The motor folds back above the barrel on a common gearbox.
        b.box(rear-2, -6, 0, 4, 22, 12, IRON)
        b.box(rear+5, 7, 0, 10, 8, 8, ALLOY, south=[s*10 for s in '45543322'])
        b.box(rear+11, 7, 0, 2, 8, 8, RUBBER)
        eye(b, rear-8)
    elif v == 6:
        b.box(rear-1, -3, 0, 2, 6, 6, RUBBER)
        rod(b, rear-8, 6)
        eye(b, rear-12)
    elif guided or v == 3:
        b.box(rear-1, -height//2-2, 0, 2, height+4, 14, ORANGE)
    else:
        eye(b, rear-4)

    for y in ((-5, 5) if v == 5 else (0,)):
        b.box(1, y-3, 0, 2, 6, 6, RUBBER)
        rod(b, 2, stroke, y)
    end = stroke+2
    if v == 7:
        for y in (-6, 6):
            b.box(1, y-2, 0, 2, 4, 4, IRON)
            rod(b, 2, stroke, y, 2)
    if guided:
        b.box(end+1, -9, 0, 2, 18, 10, ORANGE)
    elif v == 3:
        b.box(end+1, -6, 0, 2, 12, 12, ORANGE)
        b.box(end+2.5, -5, 0, 1, 10, 10, RUBBER)
    elif v == 1:
        b.box(end+1, -4, 0, 2, 8, 12, IRON)
        for z in (-5, 5):
            eye(b, end+6, z, 2)
    else:
        eye(b, end+4)
