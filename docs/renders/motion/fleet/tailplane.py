"""Horizontal tail with a fixed centre saddle and hinged rear elevator.

Paired elevators on a common hinge line
https://www.grc.nasa.gov/WWW/K-12/VirtualAero/BottleRocket/airplane/elv.html
Foam trainer tail with a centre cutout for the rudder
https://www.flitetest.com/blogs/articles/aileronrc-trainer-plane-scratch-build
"""
from materials import BLUE, CHALK, ORANGE

BASE = 'loose'
EYE = (32, 102, 100)
NAMES = ('Split elevator', 'Inset strip', 'Swept nose', 'Oval tips',
         'Horn balance', 'Deep centre', 'Fixed tips', 'Clipped corners')


def draw(b, v, span=40):
    assert span % 2 == 0 and 32 <= span <= 80
    tip = span // 2
    # Seat on the tail deck at z = 36. The fin sits on the blue panel.
    b.box(0, 0, -1, 8, 2, 10, BLUE)
    if v in (1, 3, 7):
        b.box(0, 0, 8, 8, 2, 4, CHALK)

    for side in (-1, 1):
        def panel(lo, hi, front, rear, mat=CHALK):
            b.box(side*(lo+hi)/2, 0, (front+rear)/2, hi-lo, 2, rear-front, mat)

        # Leading edges are independent of the straight hinge line at z = 5.
        cuts = (
            (),
            (),
            ((7, -4), (10, -2), (13, 0)),
            ((tip-6, -5), (tip-4, -3), (tip-2, 0)),
            (),
            (),
            ((tip-5, -4),),
            ((tip-9, -4), (tip-6, -2), (tip-3, 1)),
        )[v]
        start, front = 4, -6
        for edge, new_front in cuts:
            panel(start, edge, front, 4)
            start, front = edge, new_front
        end_fixed = tip-3 if v == 4 else tip-2
        if start < end_fixed:
            panel(start, end_fixed, front, 4)
        if v == 4:
            # The outboard end travels ahead of the hinge axis.
            panel(tip-3, tip, front, 0)
            panel(tip-2, tip, 2, 10, 'red')
        else:
            panel(tip-2, tip, front, 10 if v == 6 else 4, 'red')

        end = tip - (0, 4, 2, 2, 2, 0, 3, 2)[v]
        for x in (6, end-2):
            panel(x-1, x+1, 4, 6, ORANGE)
        if v in (3, 5, 7):
            # Reduce the outer chord toward the tip.
            step = end - (3 if v != 5 else 6)
            panel(4, step, 6, 12 if v == 5 else 10)
            panel(step, end, 6, 9 if v == 5 else 8)
        else:
            panel(4, end, 6, 10)
