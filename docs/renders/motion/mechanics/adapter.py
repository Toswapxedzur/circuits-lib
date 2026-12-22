"""A stepped drive socket. The motor pin and shaft A meet at z = 0.

Unequal bores and pinch bolts https://www.gobilda.com/clamping-shaft-couplers
Square inserts https://www.vexrobotics.com/hs-hardware.html
The rear bore takes the gearmotor's 2 × 2 pin. The orange end takes shaft A.
"""
from materials import ALLOY, IRON, ORANGE, RUBBER

BASE = 'loose'
EYE = (46, 34, 100)
NAMES = ('Step sleeve', 'Set screw', 'Split clamp', 'Flange',
         'Rubber link', 'Ferrule', 'Side bolts', 'Fork clip')


def sleeve(b, rear, front, bore, width, metal):
    """Four walls with a continuous highlight across the top of the mouth."""
    depth = front-rear
    wall = (width-bore)//2
    z = (front+rear)/2
    assert width == bore+wall*2 and wall > 0
    stripe = '6' + '5'*(width//2-1) + '4'*(width//2-1) + '3'
    b.box(0, 20+bore//2, z, width, wall, depth, metal,
          up=[stripe]*depth, south=[stripe]*wall, down=['1'*width]*depth)
    b.box(0, 20-width//2, z, width, wall, depth, metal,
          south=['3'*(width//2)+'2'*(width//2)]*wall, up=['1'*width]*depth)
    for sign in (-1, 1):
        dark = ['1'*depth]*bore
        side = {'east': dark} if sign < 0 else {'west': dark}
        b.box(sign*(bore+wall)/2, 20-bore//2, z, wall, bore, depth, metal,
              south=[('4' if sign < 0 else '3')*wall]*bore, **side)


def draw(b, v):
    # A common 5 px engagement keeps even the widest clamp clear of the boss.
    if v == 0:
        sleeve(b, -5, -1, 2, 4, IRON)
        sleeve(b, -1, 0, 2, 6, ALLOY)
        sleeve(b, 0, 5, 4, 6, ALLOY)
        sleeve(b, 5, 6, 4, 6, ORANGE)
    elif v == 1:
        sleeve(b, -5, 0, 2, 8, IRON)
        sleeve(b, 0, 6, 4, 8, IRON)
        sleeve(b, 6, 8, 4, 6, ORANGE)
        b.box(0, 24, -2.5, 4, 2, 4, ALLOY, up='6554 5003 4003 4332')
    elif v == 2:
        # Two raised jaws straddle the split and a bolt bridges the gap.
        sleeve(b, -5, 0, 2, 6, ALLOY)
        sleeve(b, 0, 6, 4, 8, IRON)
        sleeve(b, 6, 7, 4, 8, ORANGE)
        for x in (-2, 2):
            b.box(x, 23, -2.5, 2, 3, 5, ALLOY)
        b.box(0, 24, -2.5, 2, 1, 1, IRON)
        b.box(3.5, 23, -2.5, 1, 3, 3, IRON, east='554 403 322')
    elif v == 3:
        sleeve(b, -5, -1, 2, 6, IRON)
        sleeve(b, -1, 0, 2, 10, IRON)
        sleeve(b, 0, 1, 4, 10, ALLOY)
        sleeve(b, 1, 5, 4, 6, ALLOY)
        sleeve(b, 5, 7, 4, 6, ORANGE)
        for x in (-4, 4):
            b.box(x, 19, 1.5, 2, 2, 1, IRON, south='54 21')
    elif v == 4:
        sleeve(b, -5, -1, 2, 6, ALLOY)
        sleeve(b, -1, 0, 2, 10, RUBBER)
        sleeve(b, 0, 3, 4, 10, RUBBER)
        sleeve(b, 3, 7, 4, 8, ALLOY)
        sleeve(b, 7, 9, 4, 6, ORANGE)
    elif v == 5:
        sleeve(b, -5, -2, 2, 4, ALLOY)
        sleeve(b, -2, 0, 2, 6, ALLOY)
        sleeve(b, 0, 4, 4, 6, ORANGE)
        sleeve(b, 4, 7, 4, 8, IRON)
        sleeve(b, 7, 8, 4, 6, ORANGE)
    elif v == 6:
        sleeve(b, -5, 0, 2, 6, IRON)
        sleeve(b, 0, 7, 4, 6, ALLOY)
        sleeve(b, 7, 8, 4, 6, ORANGE)
        for z in (-2.5, 3.5):
            b.box(4, 18, z, 2, 4, 4, IRON, east='6554 5003 4003 4332')
    elif v == 7:
        # A U-shaped spring clip closes over the two flats of the socket.
        sleeve(b, -5, 0, 2, 6, ALLOY)
        sleeve(b, 0, 5, 4, 8, IRON)
        sleeve(b, 5, 8, 4, 6, ORANGE)
        b.box(0, 24, 2.5, 10, 1, 3, ALLOY)
        for sign in (-1, 1):
            b.box(sign*4.5, 16, 2.5, 1, 8, 3, ALLOY)
            b.box(sign*4, 15, 2.5, 2, 1, 3, ALLOY)
