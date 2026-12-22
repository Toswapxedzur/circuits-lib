"""Loose linear racks with the 4 × 3 teeth of the selected spur gears.

KHK's straight bars and predrilled racks informed the steel profiles.
https://khkgears.net/pdf/2023/gear-rack.pdf#page=2
REV's slot-mounted nylon strip informed the angle and guide profiles.
https://www.revrobotics.com/rev-41-1503/
"""
from math import pi
from materials import ALLOY, CHALK, IRON, ORANGE

NAMES = ('Steel bar', 'Nylon insert', 'Drilled bar', 'Double rack',
         'Open web', 'Angle foot', 'Guide rail', 'Tie rod eyes')
BASE = 'loose'
EYE = (26, 47, 100)


def draw(b, v, count=5):
    # Each selected wheel advances 3π pixels per tooth. Round each location
    # independently on the drawing grid to avoid accumulating pitch error.
    assert count >= 5
    pitch = 3*pi
    half = round(count*pitch/2)
    length = 2*half
    depth = (5, 5, 5, 5, 4, 5, 7, 5)[v]
    stock = (IRON, CHALK, ALLOY, IRON, ALLOY, CHALK, IRON, ALLOY)[v]
    for i in range(count):
        x = round((i-(count-1)/2)*pitch)
        b.box(x, 20, 0, 4, 3, depth, stock,
              up=['6554']*depth, south='5544 4433 3322')
        if v == 3:
            b.box(x, 13, 0, 4, 3, depth, stock, south='4433 3322 2211')

    if v in (0, 3):
        b.box(0, 16, 0, length, 4, depth, stock)
    elif v == 1:
        b.box(0, 18, 0, length, 2, depth, stock)
        b.box(0, 15, 0, length, 3, depth+2, IRON)
    elif v in (2, 4):
        # Through bores and rectangular lightening windows share two rails.
        slot = 2 if v == 2 else 4
        b.box(0, 18, 0, length, 2, depth, stock)
        b.box(0, 16-slot, 0, length, 2, depth, stock)
        if v == 2:
            end = (half-4)//12
            holes = [(12*i-1, 12*i+1) for i in range(-end, end+1)]
        else:
            n = max(2, length//16)
            edges = [round(i*length/n)-half for i in range(n+1)]
            holes = [(a+2, c-2) for a, c in zip(edges, edges[1:])]
        left = -half
        for right, start in holes + [(half, half)]:
            b.box((left+right)/2, 18-slot, 0, right-left, slot, depth, stock)
            left = start
    elif v == 5:
        b.box(0, 16, 0, length, 4, depth, stock)
        b.box(0, 14, 2, length, 2, depth+4, stock)
    elif v == 6:
        b.box(0, 18, 0, length, 2, depth, stock)
        b.box(0, 15, 0, length, 3, 3, ALLOY)
        b.box(0, 13, 0, length, 2, 9, IRON)
    else:
        b.box(0, 16, 0, length, 4, depth, stock)
        for s in (-1, 1):
            x = s*(half+3)
            for y in (15, 19):
                b.box(x, y, 0, 6, 2, depth, ORANGE)
            for dx in (-2, 2):
                b.box(x+dx, 17, 0, 2, 2, depth, ORANGE)
