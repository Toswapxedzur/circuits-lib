"""Rotary fixture plates with an access window or parallel clamping slots.

The rectangular pallet and parallel slots follow the two GROB table faces.
https://tmgwest.com/wp-content/uploads/2020/02/GROB_G352-G552-G751.pdf#page=12
"""
from materials import ORANGE

NAMES = ('Open bridge', 'Twin slots')


def draw(b, v):
    if v == 0:
        # Two edge strips tie the end plates around a 15 x 11 window.
        for z in (-8, 8):
            b.box(0, 28, z, 15, 3, 5, ORANGE)
        rails = (-12, 12)
    else:
        # Leave both ends of each slot open around the central web.
        for x in (-6, 6):
            b.box(x, 28, 0, 3, 3, 5, ORANGE)
        rails = (-12, 0, 12)

    for x in rails:
        b.box(x, 28, 0, 9, 3, 21, ORANGE)
        for z in (-6, 6):
            b.stud(x, 31, z)
