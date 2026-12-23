"""Lift-off steel bodies with corner castings, corrugations and locking rods.

Dry box, high cube, refrigerated box, open top and flat rack
https://www.hapag-lloyd.com/en/services-information/cargo-fleet/container.html
Corrugated side sheets, removable steel roof and corner posts
https://www.hapag-lloyd.com/content/dam/website/downloads/local_info/HPL-THINK_BIG.pdf#page=4
"""
from materials import ALLOY, CHALK, IRON, RUBBER
from flatcar import HALF, TIMBER, cargo_feet

BASE = 'loose'
EYE = (64, 44, 100)
NAMES = ('Dry box', 'High cube', 'Open top', 'Lift roof',
         'Side doors', 'Cold box', 'Half height', 'Flat rack')


def doors(b, x, y, tall, shell, side=False):
    """Two leaves against a dark seal, with a rod and lever on each."""
    def panel(out, bottom, across, width, height, depth, mat):
        if side:
            b.box(x+across, bottom, 24+out, width, height, depth, mat)
        else:
            b.box(x+out, bottom, across, depth, height, width, mat)

    panel(.5, y, 0, 48, tall, 1, RUBBER)
    for s in (-1, 1):
        panel(1.5, y, 12*s, 22, tall, 1, shell)
        panel(2.5, y, 7*s, 2, tall, 1, ALLOY)
        panel(3.5, y+tall//3, 10*s, 8, 2, 1, IRON)


def draw(b, v, half=HALF):
    assert half >= 60 and half % 12 == 0
    cargo_feet(b, half)
    shell = ('red', 'green', 'amber', 'teal', 'red', CHALK, 'green', 'amber')[v]
    tall = (42, 50, 42, 42, 42, 42, 20, 34)[v]
    length = 2*half
    top = 8+tall
    b.box(0, 4, 0, length+8, 4, 56, IRON if v == 7 else shell)
    if v == 7:
        b.box(0, 8, 0, length, 2, 56, TIMBER)
    for s in (-1, 1):
        # The end rails carry the two top castings, even on the rack.
        x = s*(half+2)
        for z in (-26, 26):
            b.box(x, 8, z, 4, tall, 4, shell)
            b.box(x, top, z, 4, 4, 4, ALLOY, up='5554 4113 4113 4433')
        b.box(x, top, 0, 4, 4, 48, shell)
        if v != 7:
            b.box(0, top, s*26, length, 4, 4, shell)
        if s == 1 and v != 7:
            doors(b, half, 8, tall, shell)
        else:
            b.box(s*(half+1), 8, 0, 2, tall, 48, shell)
            for z in range(-18, 19, 9):
                b.box(s*(half+3), 8, z, 2, tall, 4, shell)

    if v == 7:
        return
    if v not in (2, 6):
        b.box(0, top, 0, length, 2, 48, shell)
        if v == 3:
            for s in (-1, 1):
                b.box(s*half/2, top+2, 0, half-2, 2, 46, ALLOY)
        elif v != 5:
            for x in range(6-half, half, 12):
                b.box(x, top+2, 0, 5, 1, 40, shell)

    for s in (-1, 1):
        if v == 4 and s == 1:
            for x in (-24, 24):
                doors(b, x, 8, tall, shell, side=True)
            for edge in (-1, 1):
                b.box(edge*(half+48)/2, 8, 25, half-48, tall, 2, shell)
        else:
            b.box(0, 8, 25*s, length, tall, 2, shell)
            if v == 5:
                # The insulated van carries a flush condenser grille.
                b.box(half-14, 12, 26.5*s, 20, tall-8, 1, IRON)
                for y in range(15, top-5, 4):
                    b.box(half-14, y, 27.5*s, 16, 2, 1, ALLOY)
            else:
                for x in range(4-half, half, 8):
                    b.box(x, 8, 27*s, 4, tall, 2, shell, south=['4432']*tall)
