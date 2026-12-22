"""Bushed control arms with a common 6 × 6 seat for the loose ball joint.

A and L arms, pivot bushes and the spring seat
https://www.moogparts.com/parts-matter/guide-to-control-arms.html
https://www.autozone.com/suspension-steering-tire-and-wheel/control-arms
"""
from itertools import groupby
from math import degrees,atan2,hypot
from materials import ALLOY, IRON, ORANGE, RUBBER

BASE = 'loose'
EYE = (54, 124, 95)
NAMES = ('Wishbone', 'L arm', 'Spring pan', 'Wide fork',
         'Pressed web', 'Y arm', 'Single link', 'Shock tabs')


def pivot(b, z, metal, depth=6):
    # The square pin swings freely inside a 6 px opening. Rubber projects
    # beyond the steel jacket so the bush remains visible when viewed end-on.
    for radius, d, mat in ((5, depth, metal), (4, depth+2, RUBBER)):
        for s in (-1, 1):
            b.box(0, 20+s*(radius-.5)-.5, z, 2*radius, 1, d, mat)
            b.box(s*(radius-.5), 21-radius, z, 1, 2*radius-2, d, mat)


def draw(b, v, reach=24):
    """Lengthen the web between the fixed-size bushes and the outboard eye."""
    assert reach >= 24
    metal = ALLOY if v in (0, 2, 5, 7) else IRON
    eye = -12 if v == 1 else 0
    if v == 6:
        pivot(b, 0, metal, 10)
    else:
        for z in (-12, 12):
            pivot(b, z, metal)
    for s in (-1, 1):
        b.box(reach, 18, eye+4*s, 10, 4, 2, ORANGE)
        b.box(reach+4*s, 18, eye, 2, 4, 6, ORANGE)

    if v == 0:
        # Straight bars sit in short square end blocks. The narrow faces
        # keep a full rectangular texture grid at any reach.
        span=reach-14
        angle=degrees(atan2(9,span))
        for s in (-1,1):
            b.box(6.5,17,12*s,3,6,6,metal)
            b.box(reach-6.5,17,3*s,3,5,6,metal)
            b.blade(reach/2,18,7.5*s,round(hypot(span,9)),3,3,
                    metal,-s*angle)
        return

    # Build the two legs on one plane and merge the runs. Use one outline
    # for the whole stamping to avoid shading seams along the diagonals.
    stock = set()
    end = reach-5
    mid = (5+end)//2
    for x in range(5, end):
        t = (x-5)/(end-6)
        def fill(lo, hi):
            stock.update((x, z) for z in range(lo, hi))
        if v == 1:
            fill(-15, -9)
            if x < 10:
                fill(-9, 15)
            elif x < 16:
                fill(-9, 15-4*(x-9))
        elif v == 6:
            fill(-4, 4)
        elif v == 5 and x >= mid:
            fill(-3, 3)
        else:
            if v == 3:
                a, w = (11 if x < end-4 else 6), 2
            elif v == 5:
                a, w = round(12-10*(x-5)/(mid-6)), 2
            else:
                a, w = round(12-9*t), 3 if v in (2, 4) else 2
            for s in (-1, 1):
                fill(a*s-w, a*s+w)
            if v == 3 and x >= end-4:
                fill(-13, 13)
            elif v == 4 and not (mid-3 <= x < mid+2):
                fill(-a, a)
            elif (v == 2 and x < mid+4) or (v == 7 and mid-2 <= x < mid+2):
                fill(-a, a)

    def runs(x):
        spans = []
        for occupied, group in groupby(range(-15, 15), lambda z: (x, z) in stock):
            if occupied:
                values = list(group)
                spans.append((values[0], values[-1]+1))
        return tuple(spans)

    def shade(x, z):
        light = ((x-1, z) not in stock) + ((x, z-1) not in stock)
        shade = ((x+1, z) not in stock) + ((x, z+1) not in stock)
        return str(3 + (z < 3) + light - shade)

    h = 2 if v in (2, 4) else 4
    for spans, xs in groupby(range(5, end), runs):
        xs = list(xs)
        for lo, hi in spans:
            art = [''.join(shade(x, z) for x in xs) for z in range(lo, hi)]
            b.box((xs[0]+xs[-1]+1)/2, 20-h/2, (lo+hi)/2, len(xs), h,
                  hi-lo, metal, up=art)

    if v == 2:
        # A shallow square pocket locates the foot of the spring.
        for s in (-1, 1):
            b.box(mid-1, 21, 5.5*s, 12, 2, 1, IRON)
            b.box(mid-1+5.5*s, 21, 0, 1, 2, 10, IRON)
    if v == 7:
        # The standard damper eye is 8 px deep, with a 4 px pin opening.
        for s in (-1, 1):
            b.box(mid, 22, 5*s, 4, 7, 2, IRON)
        b.box(mid, 25, 0, 4, 4, 8, ALLOY)
        for s in (-1, 1):
            b.box(mid, 25, 6.5*s, 4, 4, 1, ALLOY)
