"""Telescoping dampers with a rod, seal, barrel and two attachment points.

Mounting eyes, pins and fork
https://www.shockwarehouse.com/pages/shock-absorber-mounting-types-explained-eyelet-bar-pin-stem-and-more
Spring around a damper, with optional piggyback reservoir
https://www.nitron.com/nitron-technology/nitron-r3-coilover-kits/
"""
from materials import ALLOY, IRON, ORANGE, RUBBER
from spring import wind

BASE = 'loose'
EYE = (42, 24, 100)
NAMES = ('Double eye', 'Coilover', 'Bellows', 'Stem mount',
         'Clevis', 'Piggyback', 'Helper spring', 'Inverted')


def eye(b, y, z=0, depth=6, sleeve=True):
    """A transverse pin passes through a 4 px opening at each pivot."""
    for sign in (-1, 1):
        b.box(0, y-4 if sign < 0 else y+3, z, 8, 1, depth, ORANGE)
        b.box(sign*3.5, y-3, z, 1, 6, depth, ORANGE)
        b.box(0, y-3 if sign < 0 else y+2, z, 6, 1, depth+2 if sleeve else depth, RUBBER)
        b.box(sign*2.5, y-2, z, 1, 4, depth+2 if sleeve else depth, RUBBER)


def draw(b, v, span=40):
    # Distance between eyes. Keep end hardware and piston width fixed.
    assert span >= 40 and span % 2 == 0
    end = span-4
    if v == 4:
        for z in (-5, 5):
            eye(b, 0, z, 2, False)
        b.box(0, 4, 0, 8, 2, 12, IRON)
    else:
        eye(b, 0)
    if v == 3:
        b.box(0, end, 0, 10, 1, 10, ALLOY)
        b.box(0, end+1, 0, 8, 3, 8, RUBBER)
        b.box(0, end+4, 0, 6, 2, 6, ORANGE)
        b.box(0, end+6, 0, 4, 3, 4, ALLOY)
    else:
        eye(b, span)

    coil = v in (1, 4, 5, 6, 7)
    bottom = 6 if v == 4 else 4
    if coil:
        for y in (bottom, end-2):
            b.box(0, y, 0, 16, 2, 16, IRON)
        bottom += 2
        end -= 2
        if v == 6:
            wind(b, bottom, (5,), (8, 8), material=ALLOY)
            for sign in (-1, 1):
                b.box(0, bottom+7, sign*5.5, 16, 1, 5, RUBBER)
                b.box(sign*5.5, bottom+7, 0, 5, 1, 6, RUBBER)
            first = bottom+8
        else:
            first = bottom
        rise = end-first-2
        turns = (rise+6)//8
        pitches = [rise*(i+1)//turns-rise*i//turns for i in range(turns)]
        wind(b, first, pitches, [8]*(turns+1), material=ORANGE if v == 7 else ALLOY)

    # Show only the visible section of the sliding rod above the seal.
    split = span//2
    if v == 7:
        b.box(0, bottom, 0, 4, split-bottom, 4, ALLOY, south=['3652']*(split-bottom))
        b.box(0, split, 0, 8, 2, 8, RUBBER)
        b.box(0, split+2, 0, 6, end-split-2, 6, IRON)
    else:
        width = 6 if coil else 10
        b.box(0, bottom, 0, width, split-bottom, width, IRON)
        b.box(0, split, 0, width+2, 2, width+2, ALLOY)
        b.box(0, split+2, 0, 6, 1, 6, RUBBER)
        if v == 2:
            for y in range(split+3, end):
                size = 8 if y % 2 else 12
                b.box(0, y, 0, size, 1, size, RUBBER)
        else:
            length = end-split-3
            b.box(0, split+3, 0, 4, length, 4, ALLOY, south=['3652']*length)
    if v == 5:
        b.box(10, 4, 0, 4, 2, 4, IRON)
        b.box(15, 4, 0, 6, 2, 6, ALLOY)
        b.box(15, 6, 0, 6, 12, 6, IRON)
        b.box(15, 18, 0, 6, 2, 6, ALLOY)
