"""Two square-tube ends articulated on a pin, shown at right angles.
https://www.iscsl.co.uk/hinge-2-way-connector-for-square-tubes/thclq/
https://www.indifit.co.uk/products/tcr2-plastic-pivoting-hinged-square-2-way-tube-connectors
"""
from frame.joints import block, pin, socket
from materials import IRON, ALLOY, BLUE

NAMES = ('Plain fork', 'Lap joint', 'Steel cheeks', 'Wing nut',
         'Five leaves', 'Slim straps', 'Lock lever', 'Twin lugs')
BASE = 'loose'
EYE = (72, 60, 100)


def draw(b, v):
    # Successive knuckle widths, from rear to front along the hinge pin.
    # The stationary leaves point up. The alternate leaves swing to the right.
    stack = ((2, 4, 2), (4, 4), (2, 6, 2), (3, 4, 3),
             (2, 2, 2, 2, 2), (3, 3), (4, 6), (2, 4, 2))[v]
    half = sum(stack)//2
    size = (8, 8, 10, 10, 10, 8, 10, 8)[v]
    lip = (None, None, ALLOY, None, None, BLUE, BLUE, None)[v]
    fork = (BLUE, IRON, ALLOY, BLUE, ALLOY, IRON, BLUE, IRON)[v]
    tongue = (IRON, ALLOY, IRON, ALLOY, BLUE, ALLOY, IRON, BLUE)[v]
    width = (6, 8, 8, 6, 6, 6, 8, 6)[v]
    radius = width//2
    shoulder = size if not lip else 8
    # Five pixels of clearance at each shoulder. A moving leaf reaches at
    # most hypot(4, 3) towards the opposite shoulder as the joint opens.
    socket(b, 'up', size, lip)
    block(b, 0, 5.5, 0, shoulder, 1, shoulder, fork)
    z = -half
    for i, depth in enumerate(stack):
        if i % 2 == (v == 7):
            block(b, 0, 0, z+depth/2, width, 6, depth, fork)
            block(b, 0, 4, z+depth/2, 4 if v == 5 else width, 2, depth, fork)
        else:
            block(b, 0, 0, z+depth/2, 2, 2, depth, IRON)
        z += depth

    # Heads on the fixed pin. A lever or a pair of wings tightens the joint.
    block(b, 0, 0, -half-.5, 4, 4, 1, IRON)
    if v == 3:
        block(b, 0, 0, half+1, 4, 4, 2, IRON)
        for s in (-1, 1):
            block(b, s*3.5, 0, half+2, 3, 2, 2, ALLOY)
        pin(b, 0, 0, half+2)
    elif v == 6:
        block(b, 0, 0, half+1, 4, 4, 2, ALLOY)
        block(b, 0, -4, half+1, 2, 4, 2, IRON)
        block(b, 0, -8, half+1, 4, 4, 2, BLUE)
        pin(b, 0, 0, half+2, 2, IRON)
    else:
        pin(b, 0, 0, half, 2 if v in (4, 5) else 4, IRON if v in (1, 2, 4) else ALLOY)

    start = len(b.data['elements'])
    socket(b, 'x', size, lip)
    block(b, 5.5, 0, 0, 1, shoulder, shoulder, tongue)
    z = -half
    for i, depth in enumerate(stack):
        if i % 2 != (v == 7):
            # A square 4 x 4 opening clears all four corners of the 2 x 2 pin.
            mid = z+depth/2
            for s in (-1, 1):
                block(b, 2.5*s, 0, mid, 1, 4, depth, tongue)
                block(b, 0, s*(2+radius)/2, mid, 6, radius-2, depth, tongue)
            block(b, 4, 0, mid, 2, 4 if v == 5 else width, depth, tongue)
        z += depth
    return start
