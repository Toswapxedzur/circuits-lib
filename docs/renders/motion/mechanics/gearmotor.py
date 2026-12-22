"""Brushed motors with a reduced-speed output on the bearing C centreline.

Metal can, rear tabs and brass gearbox plates https://www.pololu.com/product/1101
Offset and right-angle cases https://www.pololu.com/category/158/mini-plastic-gearmotors
The 2 px square pin and two-snap orange mount are CircuitsLib fittings.
"""
from materials import ALLOY, IRON, ORANGE, CHALK, RUBBER

BASE = 'orange'
EYE = (88, 55, 97)
NAMES = ('Brass plates', 'High motor', 'Side motor', 'Upright',
         'Low motor', 'Twin output', 'Open winding', 'Two stages')
BRASS = '533321 744421 9F6929 BE8C40 D9AB5D F4CB7C FFE6A5'


def casing(b, x, y, z, length, axis='z'):
    """A pressed steel can with paired cooling slots and a dark brush cap."""
    line = '65554443'
    slots = '54004003'
    top = [line] * length
    for i in (2, 3):
        top[i] = slots
    if axis == 'z':
        b.box(x, y-4, z-length/2, 8, 8, length, ALLOY, up=top,
              east=[v*length for v in '44332221'])
        b.box(x, y-4, z-length-1, 8, 8, 2, RUBBER)
        for s in (-2, 2):
            b.box(x+s, y-1, z-length-3, 1, 2, 2, BRASS)
    elif axis == 'x':
        b.box(x+length/2, y-4, z, length, 8, 8, ALLOY,
              up=[''.join(row) for row in zip(*top[::-1])],
              south=[v*length for v in '45543322'])
        b.box(x+length+1, y-4, z, 2, 8, 8, RUBBER)
        for s in (-2, 2):
            b.box(x+length+3, y-1, z+s, 2, 2, 1, BRASS)
    else:
        b.box(x, y, z, 8, length, 8, ALLOY, south=top,
              east=['43322221']*length)
        b.box(x, y+length, z, 8, 2, 8, RUBBER)
        for s in (-2, 2):
            b.box(x+s, y+length+2, z, 1, 2, 2, BRASS)


def output(b, sign=1):
    # The adapter seats over the last five units. Leave one free at the boss.
    b.box(0, 13, sign*5, 6, 6, 2, IRON,
          south='554433 443322 431122 431122 332222 322211')
    b.box(0, 15, sign*9, 2, 2, 6, ALLOY, up=['65']*5+['54'],
          east='444443 222221', south='54 32')


def draw(b, v):
    floor = (10, 10, 10, 10, 6, 10, 10, 10)[v]
    b.box(0, 4, 0, 14, 2, 8, ORANGE)
    if floor > 6:
        for x in (-4, 4):
            b.box(x, 6, 0, 2, floor-6, 8, IRON)

    if v == 0:
        casing(b, 0, 16, -4, 11)
        for z in (-3, 3):
            b.box(0, 10, z, 12, 12, 2, BRASS)
        b.box(0, 11, 0, 10, 9, 4, IRON)
        for x in (-5, 5):
            b.box(x, 20, 0, 2, 2, 4, BRASS)
    elif v in (1, 4):
        # The same parallel train can put the motor above or below the axle.
        height = 16
        b.box(0, floor, -1, 12, height, 6, CHALK)
        b.box(0, floor, 3, 12, height, 2, IRON)
        casing(b, 0, 22 if v == 1 else 10, -4, 10)
    elif v in (2, 5):
        b.box(0, 10, 0, 12, 12, 8, CHALK if v == 2 else IRON)
        if v == 2:
            casing(b, 6, 16, 0, 8, 'x')
        else:
            casing(b, 0, 22, 0, 8, 'y')
            output(b, -1)
    elif v == 3:
        b.box(0, 10, 0, 12, 12, 8, IRON)
        b.box(0, 22, 0, 12, 2, 10, BRASS)
        casing(b, 0, 24, 0, 10, 'y')
    elif v == 6:
        # Four stays hold the brush plate around an exposed armature.
        b.box(0, 10, 0, 12, 12, 8, IRON)
        b.coil(0, 13, -9, 6, 6, 10, axis='z')
        for x in (-4, 4):
            for y in (11, 19):
                b.box(x, y, -9, 2, 2, 10, ALLOY)
        b.box(0, 11, -15, 10, 10, 2, RUBBER)
        for x in (-2, 2):
            b.box(x, 15, -17, 1, 2, 2, BRASS)
    elif v == 7:
        casing(b, 0, 16, -9, 8)
        b.box(0, 11, -6.5, 10, 10, 5, IRON)
        b.box(0, 10, .5, 12, 12, 7, ALLOY)
        b.box(0, 10, -3.5, 12, 12, 1, BRASS)
    output(b)
