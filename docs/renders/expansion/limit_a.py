"""Lever microswitches. The steel leaf bears on a short plunger."""
from math import atan, degrees

from knife_a import tilt

NAMES = ('Long leaf', 'Wide leaf', 'Reverse leaf', 'Low profile')


def draw(b, v, active):
    # Body centre, width, height, leaf length and depth, hinge, case and key.
    cx, w, h, length, depth, pin, case, key = (
        (-1, 15, 6, 17, 3, -7, 'black', 'red'),
        ( 0, 15, 7, 15, 5, -6, 'blue',  'black'),
        ( 2, 13, 6, 16, 3,  7, 'black', 'amber'),
        (-2, 13, 4, 16, 3, -7, 'iron',  'red'),
    )[v]
    sign = -1 if pin > 0 else 1
    top = 4+h
    # Two recessed mounting holes in the moulding.
    face = ['4'*(w//2)+'3'*(w-w//2)] + ['3'*(w-1)+'2']*(h-2) + ['2'*w]
    face[h-3:h-1] = ['300'+'3'*(w-6)+'002', '211'+'3'*(w-6)+'112']
    b.box(cx, 4, 0, w, h, depth+2, case, south=face)
    for side in (-1, 1):
        b.box(pin, top, side*(depth+1)/2, 3, 3, 1, case)
    # The leaf rises two pixels from the pivot to the plunger's near edge.
    b.box(pin+sign*7, top, 0, 3, 1 if active else 3, 3, key)
    angle = 0 if active else sign*degrees(atan(2/5.5))
    tilt(b, (pin,top+1), angle, pin+sign*(length-3)/2, top+1, 0,
         length, 1, depth, 'steel', south=['3'*(length-1)+'2'])
