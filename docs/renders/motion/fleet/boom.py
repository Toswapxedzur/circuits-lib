"""RC helicopter boom from the fuselage at -Z to the transverse tail shaft.

Align T-Rex 700E, tube, pushrod guides and side plates on the tail box
https://www.align.com.tw/index.php/helicopter-en/f3c700e/
Miniature Aircraft X-Cell ST, fin clamp, rod guides and tail transmission
https://www.vrhc.co.uk/images/RC_Helicopters/USA/Miniature_Aircraft/X-Cell_ST/XCell_ST.pdf#page=38

The shaft mounts along X. Its 6 px passage stays open through both cheeks.
The fins sit on the opposite side from the rotor, which mounts on +X.
"""
from materials import ALLOY, BLUE, CHALK, IRON, ORANGE

BASE = 'loose'
EYE = (105, 46, 38)
NAMES = ('Straight tube', 'Pitch rod', 'Tapered spar', 'Top fin',
         'Twin rails', 'Stabilizer', 'Tail skid', 'Full fin')


def bearing(b, x, z, width, radius, material):
    t = radius-3
    for s in (-1, 1):
        b.box(x, s*(radius+3)/2-t/2, z, width, t, 2*radius, material)
        b.box(x, -3, z+s*(radius+3)/2, width, 6, t, material)


def draw(b, v, span=60):
    """Span measures from the front of the clamp to the shaft centre."""
    assert isinstance(span, int) and 36 <= span <= 144
    root, tail = -span/2, span/2
    a, end = root+6, tail-5
    run = span-11
    b.box(0, -4, root+3, 8, 8, 6, BLUE)
    for s in (-1, 1):
        b.box(4.5*s, -2, root+3, 1, 4, 4, ALLOY)
    if v == 2:
        step = run//2
        b.box(0, -3, a+step/2, 6, 6, step, CHALK)
        b.box(0, -2, a+(run+step)/2, 4, 4, run-step, CHALK)
    elif v == 4:
        for y in (-3, 1):
            b.box(0, y, a+run/2, 4, 2, run, CHALK)
        for z in (a+run//3, end-run//3):
            b.box(0, -1, z, 4, 2, 3, BLUE)
    else:
        b.box(0, -2, a+run/2, 4, 4, run, CHALK)

    # The orange case ends at the rear of the tube. Stepped steel bearing
    # lips keep the opening legible across the side view of every boom.
    bearing(b, 0, tail, 6, 5, ORANGE)
    for s in (-1, 1):
        bearing(b, s*3.5, tail, 1, 4, IRON)
    bearing(b, 4.5, tail, 1, 4, ALLOY)

    if v in (1, 5):
        for z in (a+run//4, end-run//4):
            for s in (-1, 1):
                b.box(2.5*s, -3, z, 1, 6, 2, BLUE)
            b.box(0, 2, z, 4, 1, 2, BLUE)
            b.box(0, -4, z, 4, 2, 2, BLUE)
        b.box(0, -5, a+run/2, 1, 1, run, IRON)
        b.box(0, -5, a-1, 2, 1, 2, ALLOY)
    if v == 5:
        z = end-run//4
        b.box(0, 3, z, 22, 1, 6, CHALK)
        for s in (-1, 1):
            b.box(s*12, 3, z, 2, 1, 6, BLUE)
    if v in (3, 6, 7):
        # Offset the vertical fin against the inboard side of the case.
        # Leave its middle open for the through shaft.
        for s in ((1, -1) if v == 7 else ((1,) if v == 3 else (-1,))):
            b.box(-2, 5 if s > 0 else -10, tail, 2, 5, 8, CHALK)
            b.box(-2, 10 if s > 0 else -14, tail+1, 2, 4, 6, CHALK)
            b.box(-2, 14 if s > 0 else -16, tail+2, 2, 2, 4, BLUE)
