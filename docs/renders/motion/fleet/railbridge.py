"""Rail bridge spans with the selected concrete ties on exposed stringers.

Deck and through girders, transverse floor beams and open ties
https://www.aisc.org/media/w2zbl4nc/b306-24w.pdf#page=61
Web stiffeners, flange plates and end bearings
https://portal.ct.gov/dot/-/media/dot/publications/railroadbridgeinspectionmanualpdf.pdf#page=134
"""
from materials import ALLOY, BLUE, IRON
from railway import track

BASE = 'loose'
EYE = (43, 51, 100)
NAMES = ('Twin beams', 'Plate girders', 'Box girder', 'Open web',
         'Stepped span', 'Low sides', 'Through plates', 'Side frames')


def straight(b, length):
    """Tile the railway study, clipping the last section at a tie boundary."""
    assert length >= 72 and length % 12 == 0

    class Section:
        def box(self, x, y, z, w, h, d, mat, **art):
            if w == 72:
                for face in ('up', 'north', 'south'):
                    if face in art:
                        rows = art[face]
                        if isinstance(rows, str):
                            rows = rows.split()
                        art[face] = [r[:span] for r in rows]
                b.box(start+span/2, y, z, span, h, d, mat, **art)
            elif x+36 < span:
                b.box(start+x+36, y, z, w, h, d, mat, **art)

    for offset in range(0, length, 72):
        start = offset-length//2
        span = min(length-offset, 72)
        track.draw(Section(), 0, rectangular_concrete=True)


def girder(b, length, z, bottom, top, style):
    """Parallel flanges joined by a sheet or open rectangular panels."""
    low, height = bottom+2, top-bottom-4
    for y in (bottom, top-2):
        b.box(0, y, z, length, 2, 9, BLUE,
              south=['4'*length, '2'*length])
    bays = length//24
    ribs = [round(4+i*(length-8)/bays)-length//2 for i in range(bays+1)]
    if style == 'frame':
        for x in ribs:
            b.box(x, low, z, 4, height, 7, BLUE)
    else:
        b.box(0, low, z, length, height, 3, IRON,
              south=['3'*length]*(height-2)+['2'*length]*2)
        if style == 'ribbed':
            for x in ribs:
                b.box(x, low, z+(3 if z > 0 else -3), 2, height, 3, ALLOY)


def draw(b, v, length=120):
    straight(b, length)
    end = length//2-12
    bottom = (-8, -16, -10, -16, -8, -6, -6, -6)[v]
    if v == 2:
        for y in (bottom, 2):
            b.box(0, y, 0, length, 2, 50, BLUE)
        for s in (-1, 1):
            b.box(0, bottom+2, s*22, length, 10, 4, IRON)
            b.box(end*s, bottom+2, 0, 4, 10, 40, IRON)
    elif v < 5:
        for s in (-1, 1):
            z = s*track.HEAD
            if v == 4:
                # A deeper centre web between the two shallow bearing ends.
                b.box(0, 2, z, length, 2, 9, BLUE)
                b.box(0, -6, z, length, 8, 3, IRON)
                b.box(0, -14, z, length-40, 8, 3, IRON)
                b.box(0, -16, z, length-40, 2, 9, BLUE)
                for side in (-1, 1):
                    b.box(side*(end+2), bottom, z, 20, 2, 9, BLUE)
            else:
                girder(b, length, z, bottom, 4, ('plain', 'ribbed', None, 'frame')[v])
            b.box(s*end, -3, 0, 4, 6, 30, IRON)
    else:
        # Put the side girders outside the train. Cross beams carry the rails.
        for s in (-1, 1):
            girder(b, length, s*37.5, bottom, (12, 21, 24)[v-5],
                   ('plain', 'ribbed', 'frame')[v-5])
            b.box(0, 0, s*track.HEAD, length, 4, 9, BLUE)
        for x in (-end, 0, end):
            b.box(x, -4, 0, 6, 4, 68, IRON)
            if x:
                b.box(x, bottom, 0, 8, 2, 66, ALLOY)
    for x in (-end, end):
        for z in (-track.HEAD, track.HEAD):
            b.box(x, bottom-2, z, 10, 2, 9, ALLOY)
            b.box(x, bottom-4, z, 14, 2, 11, BLUE)
