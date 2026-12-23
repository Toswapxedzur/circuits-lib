"""Removable trailing-edge strip with two hinges and a pushrod horn.

Hinged roll surfaces, control horns and pushrods
https://www.spektrumrc.com/ProdInfo/Files/HAN4425-Manual.pdf#page=36
The linkage eye lies directly above the hinge axis.
https://www.flyrc.com/control-horn-basics/
"""
from materials import ALLOY, BLUE, ORANGE
from wing import hinges, sections

BASE = 'loose'
EYE = (53, 72, -100)
NAMES = ('Straight', 'Tapered', 'Round corner', 'Narrow strip',
         'Wedge', 'Wide strip', 'Trim tab', 'Twin horn')


def horn(b, x):
    # A stepped arm rises from the shoe to a transverse clevis eye.
    b.box(x, 1, 7, 4, 1, 2, ORANGE)
    b.box(x, 2, 6, 2, 2, 4, ORANGE)
    b.box(x, 4, 4.5, 2, 1, 3, ORANGE)
    for z in (3.5, 5.5):
        b.box(x, 5, z, 2, 1, 1, ORANGE)
    b.box(x, 6, 4.5, 2, 1, 3, ORANGE)


def draw(b, v, span=24):
    """Same origin as wing.draw at double this span. Pivot about X at y=0, z=4.5."""
    assert span >= 18 and span % 6 == 0
    start = 6 + span
    tip = start + span
    stations = (
        [(tip, 11)],
        [(start+span*i//3, 13-i) for i in range(1, 4)],
        [(tip-3, 11), (tip-1, 10), (tip, 9)],
        [(tip, 9)],
        [(tip, 12)],
        [(tip, 13)],
        [(tip, 11)],
        [(tip, 11)],
    )[v]
    bevel = 3 if v == 4 else 1
    for x, w, back, skin in sections(start, stations):
        b.box(x, -1, (6+back-bevel)/2, w, 2, back-bevel-6, skin)
        b.box(x, -1, back-bevel/2, w, 1, bevel, skin)

    for station in hinges(span):
        x = start + station
        b.box(x, -1, 4.5, 2, 2, 1, ALLOY)
        b.box(x, -1, 5.5, 2, 2, 1, ORANGE)
    if v == 6:
        b.box(start+span//2, -1, 12, 8, 1, 2, BLUE)
    centre = start + span//2
    for x in ((centre-2, centre+2) if v == 7 else (centre,)):
        horn(b, x)
