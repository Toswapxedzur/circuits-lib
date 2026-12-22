"""Single and twin ring carriers with two independent square output stubs.

Eaton's open case exposes the two side gears and the transverse spider pin.
https://www.eaton.com/content/dam/eaton/products/differentials-traction-control/eaton-ebook-5-things-differentials-epdl200-0617.pdf#page=4
The Suretrac shows an enclosing drum and a removable end flange.
https://www.eaton.com/content/dam/eaton/products/differentials-traction-control/suretrac/eaton-suretrac-brochure-en.pdf#page=1
"""
import gear
import rims
from materials import IRON, ALLOY, ORANGE

NAMES = ('Open carrier', 'Drum case', 'Twin gears', 'Four rails',
         'Pin caps', 'Window case', 'Face drive', 'Long journals')
BASE = 'loose'
EYE = (100, 44, 39)


class Station:
    """Place the standard octagonal gear panels along the output axis."""
    def __init__(self, b, z):
        self.b, self.z = b, z

    def quad(self, points, art):
        points = [[x, y, self.z+z] for x, y, z in points]
        self.b.quad(points, art)


def input_gear(b, z):
    drive = Station(b, z)
    rims.ring(drive, 10, 8, -2.5, 2.5, IRON, 'flange')
    for k in range(8):
        gear.tooth(drive, k, IRON, 5, 1)


def spider(b):
    # Two stub gears on Z. The upper and lower gears run on a common pin.
    # Their interleaved face dogs are a visual shorthand for bevel teeth.
    b.box(0, 16, 0, 2, 8, 2, IRON)
    for s in (-1, 1):
        b.box(0, 18, 5*s, 4, 4, 2, ALLOY)
        b.box(0, 19+5*s, 0, 6, 2, 6, gear.BRASS)
        b.box(0, 26 if s > 0 else 13, 0, 2, 1, 2, IRON)
        for t in (-1, 1):
            b.box(3*t, 19, 4*s, 2, 2, 4, ALLOY)
            b.box(0, 19+3*t, 4*s, 2, 2, 4, ALLOY)
            for x in (-2, 2):
                b.box(x, 19+3*s, 2*t, 2, 2, 2, gear.BRASS)


def plate(b, z, width, metal):
    # Leave a 6 px square around the rotating 4 px output shaft.
    wall = (width-6)//2
    for t in (-1, 1):
        # Clip the shoulders inside the 8 px apothem of the ring gear.
        b.box(0, 23 if t > 0 else 14, z, min(10,width), 3, 4, metal)
        b.box(0, 26 if t > 0 else 12, z, 6, 2, 4, metal)
        b.box((3+wall/2)*t, 17, z, wall, 6, 4, metal)


def draw(b, v):
    spider(b)
    if v != 6:
        input_gear(b, -9.5)
    if v in (2, 6):
        input_gear(b, 9.5)
    case = ALLOY if v in (0, 3, 5, 7) else IRON
    bridge = (4, 6, 4, 4, 6, 6, 6, 4)[v]
    for s in (-1, 1):
        # Top and bottom bridges support the pin between the end plates.
        b.box(0, 27 if s > 0 else 12, 0, bridge, 1, 14, case)
        width = 16 if v in (1, 3) else 10 if v != 4 else 12
        plate(b, s*9, width, case)
        if v == 3:
            b.box(7*s, 18, 0, 2, 4, 14, IRON)
        if v == 4:
            b.box(0, 28 if s > 0 else 10, 0, 6, 2, 6, ALLOY)
            b.box(0, 30 if s > 0 else 9, 0, 2, 1, 2, IRON)
        if v == 5:
            rims.ring(b, 9, 8, 5*s-2, 5*s+2, IRON, 'flange')
        # A bright square cut at each free end makes the two outputs visible.
        end = '6554 5443 4332 3221'
        b.box(0, 18, s*14, 4, 4, 16, ALLOY, up=['6554']*16, south=end, north=end)
        seat = 17 if v == 7 else 12
        if v == 7:
            rims.ring(b, 5, 3, 14*s-3, 14*s+3, IRON, 'tread')
        for t in (-1, 1):
            b.box(0, 22 if t > 0 else 17, s*(seat+1), 6, 1, 2, ORANGE)
            b.box(2.5*t, 18, s*(seat+1), 1, 4, 2, ORANGE)
    if v == 1:
        rims.ring(b, 9, 8, -7, 7, ALLOY, 'tread')
