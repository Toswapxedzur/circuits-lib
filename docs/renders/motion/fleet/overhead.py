"""Overhead supply above the selected straight track, travel along X.

Masts, cantilevers, portal booms, insulators, messenger and droppers
https://www.bathnes.gov.uk/sites/default/files/sitedocuments/Planning-and-Building-Control/Planning/nr_a_guide_to_overhead_electrification.pdf#page=19
Rigid aluminium rail gripping a copper contact wire
https://www.furrerfrey.ch/en/service/rigid-overhead-conductor-rail-cr4/
Suspended contact wire and stay supporting the cantilever
https://www.furrerfrey.ch/en/service/semi-tensioned-overhead-contact-line/
"""
from materials import ALLOY, BLUE, IRON
from railway import track

BASE = 'loose'
EYE = (88, 28, 100)
NAMES = ('Single arm', 'Portal', 'Catenary', 'Portal span',
         'Stayed arm', 'Ladder mast', 'Twin arms', 'Rigid rail')


def post(b, x, z, top, ladder):
    b.box(x, 4, z, 18, 4, 20, BLUE)
    b.box(x, 8, z, 14 if ladder else 10, 4, 10, IRON)
    if ladder:
        for dx in (-5, 5):
            b.box(x+dx, 12, z, 3, top-12, 5, BLUE)
        for y in range(20, top-3, 12):
            b.box(x, y, z, 7, 3, 4, BLUE)
    else:
        b.box(x, 12, z, 6, top-12, 6, BLUE,
              south=['544443']*(top-12), east=['433332']*(top-12))


def hanger(b, x, bottom):
    # A short clamp and flared insulator below each boom.
    b.box(x, bottom, 0, 6, 2, 4, IRON)
    for y, width in enumerate((8, 4, 8)):
        b.box(x, bottom+2+y*2, 0, width, 2, width, 'red')


def draw(b, v, clearance=72):
    """Measured from rail head to wire. At 72, collector 26A mounts at y=52."""
    assert clearance >= 48
    contact = 14 + clearance
    # LooseDrive paints in a temporary frame 32 px above the model.
    b.limits = (100, 100, contact+68)
    track.draw(b, 0, rectangular_concrete=True)
    b.box(0, contact, 0, 72, 2, 3, 'copper', south=['5'*72, '3'*72])
    bottom = contact+2
    if v in (2, 3, 5):
        b.box(0, bottom+8, 0, 72, 2, 2, IRON)
        for x in (-24, 0, 24):
            b.box(x, bottom, 0, 2, 8, 2, IRON)
        bottom += 10
    elif v == 7:
        b.box(0, bottom, 0, 72, 4, 4, ALLOY, south=[c*72 for c in '4332'])
        b.box(0, bottom+4, 0, 72, 2, 8, ALLOY)
        bottom += 6

    boom = bottom+8
    for x in ((-18, 18) if v == 6 else (0,)):
        hanger(b, x, bottom)
        post(b, x, -36, boom, v == 5)
        if v in (1, 3):
            post(b, x, 36, boom, False)
            b.box(x, boom, 0, 6, 4, 84, BLUE)
        else:
            b.box(x, boom, -18, 14 if v == 5 else 6, 4, 48, BLUE)
        if v == 4:
            b.box(x, boom+4, -36, 6, 10, 6, BLUE)
            # A 10 by 24 triangle gives an integer-length 26 px stay.
            b.line((x, boom+12, -36), (x, boom+2, -12), IRON)
