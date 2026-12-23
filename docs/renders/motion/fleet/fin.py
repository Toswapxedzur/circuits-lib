"""Vertical stabilizer and rudder on the tailplane centre panel.

Fixed vertical fin, hinged trailing rudder for yaw
https://www.grc.nasa.gov/WWW/K-12/VirtualAero/BottleRocket/airplane/airplane.html
Trainer outline, rudder hinge and tailplane seating
https://info.rc-wasserflieger.at/files/RM_Trainer.pdf
"""
from materials import BLUE, CHALK, ORANGE

BASE = 'loose'
EYE = (100, 38, 48)
NAMES = ('Square fin', 'Tapered fin', 'Dorsal fillet', 'Round top',
         'Horn balance', 'Wide rudder', 'Inset rudder', 'Swept fin')


def draw(b, v, height=20):
    assert 16 <= height <= 40
    b.box(0, 0, -1, 6, 2, 10, BLUE)

    def skin(low, high, front, rear, mat=CHALK):
        b.box(0, low, (front+rear)/2, 2, high-low, rear-front, mat)

    mid = height // 2
    # Each pair gives a height and the leading edge above it.
    outline = (
        ((2, -6),),
        ((2, -7), (mid-3, -5), (mid+1, -3), (height-4, -1)),
        ((2, -12), (4, -9), (6, -6), (8, -4)),
        ((2, -5), (5, -7), (height-6, -6), (height-4, -4), (height-2, -2)),
        ((2, -8), (mid, -6), (height-4, -4)),
        ((2, -5), (mid, -3)),
        ((2, -6), (mid, -4)),
        ((2, -12), (5, -9), (mid, -6), (height-5, -3), (height-2, 0)),
    )[v]
    cap = height-3 if v == 4 else height-2
    for (low, front), (high, _) in zip(outline, outline[1:]+((cap, 0),)):
        if high > low:
            skin(low, high, front, 4)
    if v == 4:
        skin(cap, height, outline[-1][1], -1, 'red')
    else:
        skin(cap, height, outline[-1][1], 10 if v == 6 else 4, 'red')

    # A gap above the elevator keeps the rudder clear of its centre join.
    top = height - (0, 0, 0, 2, 0, 0, 3, 0)[v]
    for low in (5, top-4):
        skin(low, low+2, 4, 6, ORANGE)
    if v == 4:
        # Shorten the fixed cap to clear the rudder's forward projection.
        skin(4, height-2, 6, 10)
        skin(height-2, height, 1, 10)
    elif v in (1, 3, 5, 7):
        aft = 14 if v == 5 else 11 if v == 7 else 12
        skin(4, mid, 6, aft)
        if v == 3:
            skin(mid, top-3, 6, aft-2)
            skin(top-3, top, 6, aft-3)
        else:
            skin(mid, top, 6, aft-2)
    else:
        skin(4, top, 6, 10)
