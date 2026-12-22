"""Roller links alternate with pin links. Both ends show the inner plates.
Tsubaki, roller and pin link construction and heavy plates
https://catalog.ustsubaki.com/view/304010177/8-9/
Renold, attachment holes, extended pins and through-bored pins
https://www.renoldindonesia.com/products/conveyor-chain/standard-attachments/
"""
import rims
from materials import ALLOY, IRON

BASE = 'loose'
EYE = (52, 68, 100)
NAMES = ('Waisted plates', 'Straight bars', 'Open plates', 'Extended pins',
         'Heavy plates', 'Upright lugs', 'Hollow pins', 'Duplex')
PITCH = 12
ROLLER = 3  # apothem, also half the width of the tooth lane
DUAL = (-5, 5)


def block(b, x, z, width, height, depth, metal, bore=False):
    """Cut the same two-pixel opening through a stack of square parts."""
    if not bore:
        b.box(x, 20-height/2, z, width, height, depth, metal)
        return
    for s in (-1, 1):
        b.box(x, 21 if s > 0 else 20-height/2, z,
              width, height//2-1, depth, metal)
        b.box(x+s*(width+2)/4, 19, z, width//2-1, 2, depth, metal)


def roller(b, x, z, bore):
    # Both octagonal ends are closed by the inner plates. The rectangular
    # pin inside the roller connects the two sides across the tooth lane.
    block(b, x, z, 4, 4, 2*ROLLER, IRON, bore)
    start = len(b.data['quads'])
    for k in range(8):
        rims.wall(b, k, ROLLER, z-ROLLER, z+ROLLER, ALLOY)
    for face in b.data['quads'][start:]:
        for p in face['corners']:
            p[0] += x


def link(b, x, z, depth, outer, v):
    metal = ALLOY if outer else IRON
    if v in (1, 5):
        block(b, x, z, PITCH+8, 8, depth, metal)
        if outer and v == 5:
            # A pair of shoulders and a bridge leave a through-hole in the lug.
            for side in (-1, 1):
                b.box(x+side*3, 24, z, 2, 4, depth, metal)
            b.box(x, 28, z, 8, 2, depth, metal)
        return
    width = 6 if v == 2 else 8
    height = 10 if v == 4 else 8
    for s in (-1, 1):
        block(b, x+s*PITCH/2, z, width, height, depth, metal, v == 6)
    if v == 2:
        for y in (16, 22):
            b.box(x, y, z, PITCH-width, 2, depth, metal)
    else:
        waist = (4, 8, 8, 6, 8, 8, 6, 4)[v]
        block(b, x, z, PITCH-width, waist, depth, metal)


def draw(b, v, links=3):
    assert links > 0 and links % 2 == 1
    lanes = DUAL if v == 7 else (0,)
    plate = 2 if v == 4 else 1
    for i in range(links+1):
        x = (i-links/2)*PITCH
        end = i in (0, links)
        for lane in lanes:
            roller(b, x, lane, v == 6)
            if i < links:
                outer = i % 2
                for side in (-1, 1):
                    z = lane+side*(ROLLER+(outer+.5)*plate)
                    link(b, x+PITCH/2, z, plate, outer, v)
        if end and v == 7:
            block(b, x, 0, 4, 4, 2, IRON)
        for side in (-1, 1):
            edge = lanes[-1]+ROLLER+(1 if end else 2)*plate
            length = 6 if v == 3 and side > 0 else 1
            diameter = 4 if v in (4, 6) else 3
            block(b, x, side*(edge+length/2), diameter, diameter, length,
                  ALLOY if end else IRON, v == 6)
