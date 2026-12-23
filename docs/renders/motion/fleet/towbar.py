"""Trailer tongues with a forged eye at X=Z=0 and frame fittings at +X.

Single tongues, A frames and braced drawbars
https://www.trailersauce.co.nz/everything-about-trailers/information/trailer-draw-bar-design/trailer-drawbar-design-and-function
Bolt-on and welded drawbar eyes for straight and hinged tongues
https://safholland.com/us/en/products/category/drawbar-eyes
"""
from math import atan2, degrees

from materials import ALLOY, IRON, ORANGE

BASE = 'loose'
EYE = (-40, 82, 100)
NAMES = ('Straight tongue', 'Twin rails', 'A-frame', 'Drop tongue',
         'Double eye', 'Sliding tube', 'Fork mount', 'Flat strap')


def eye(b, x):
    # Same aperture and stock thickness as the mobile scissor lift (40E).
    for side in (-1, 1):
        b.box(x, 0, 4*side, 10, 2, 2, ALLOY)
        b.box(x+4*side, 0, 0, 2, 2, 6, ALLOY)


def draw(b, v, spans=2):
    """Each extra span adds a stud pitch without changing the pin fitting."""
    assert isinstance(spans, int) and spans >= 1
    end = 12*(spans+1)
    eye(b, 0)
    if v == 2:
        # Each diagonal rests on the top faces of both end plates. The
        # 5:12:13 triangle keeps the rail length integral for every span.
        spread = 2+5*spans
        b.box(7, 0, 0, 4, 2, 10, ALLOY)
        b.box(end-4, 0, 0, 8, 2, 2*spread+4, ORANGE)
        for side in (-1, 1):
            b.blade(end/2+1, 2, side*(2+spread)/2, 13*spans, 3, 3,
                    IRON, side*degrees(atan2(5, 12)))
        return
    if v == 4:
        eye(b, end)
        b.box(end/2, 0, 0, end-10, 2, 6, ORANGE)
        return

    length = end-9
    middle = 5+length/2
    knee = end//2
    if v == 1:
        for z in (-4, 4):
            b.box(middle, 0, z, length, 2, 2, IRON)
    elif v == 3:
        b.box((5+knee)/2, 0, 0, knee-5, 2, 6, IRON)
        b.box(knee+2, 0, 0, 4, 8, 6, IRON)
        b.box((knee+end)/2, 6, 0, knee-8, 2, 6, IRON)
    elif v == 5:
        b.box((5+knee)/2, -1, 0, knee-5, 4, 4, ALLOY)
        b.box((knee+end-4)/2, -2, 0, knee-4, 6, 6, IRON)
        b.box(knee+3, 4, 0, 3, 1, 3, ALLOY)
    elif v == 6:
        b.box((end-7)/2, -1, 0, end-17, 4, 4, IRON)
        b.box(end-10, -1, 0, 4, 4, 16, IRON)
        for z in (-6, 6):
            b.box(end-4, -1, z, 8, 4, 4, ORANGE)
        return
    else:
        flat = v == 7
        b.box(middle, 0 if flat else -1, 0, length, 2 if flat else 4,
              8 if flat else 4, IRON)

    bottom = 6 if v == 3 else (-2 if v == 5 else -1)
    b.box(end-2, bottom, 0, 4, 6 if v == 5 else 4, 18 if v == 7 else 10, ORANGE)
