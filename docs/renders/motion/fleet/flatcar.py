"""Bogie underframes with end bolsters, side sills and a clear discharge bay.

Open frame with container locks, platform with end walls or side stakes
https://en.wikipedia.org/wiki/Flat_wagon
Timber and steel deck construction above two trucks
https://tsmri.org/wp-content/uploads/2023/03/TSMRI-ModelRailroadLayoutGuide.pdf#page=20
"""
from materials import BLUE, ALLOY, IRON

BASE = 'loose'
EYE = (42, 69, 106)
NAMES = ('Open frame', 'End decks', 'Cross ties', 'Twin beams',
         'Side stakes', 'Bulkheads', 'Plate girders', 'Low sides')
DECK = 42
HALF = 60
TIMBER = '54331C 734323 925C32 B77946 D19A5F ECB879 FAD69F'


def cargo_feet(b, half):
    """Four blue 8 px corner pads with recesses for the standard 3 × 1 studs."""
    for x in (-half, half):
        for z in (-24, 24):
            for s in (-1, 1):
                b.box(x+3*s, 0, z, 2, 1, 8, BLUE)
                b.box(x, 0, z+3*s, 4, 1, 2, BLUE)
            b.box(x, 1, z, 8, 3, 8, BLUE)


def draw(b, v, half=HALF):
    """Half the longitudinal stud spacing. Extend both ends in whole pitches."""
    assert half >= 60 and half % 12 == 0
    end = half+18
    for s in (-1, 1):
        # 21A's bolster finishes at y=28. Keep the sills above the
        # rotating flange envelope (20 + 14/cos(pi/8) < 36).
        pivot = s*(half-18)
        b.box(pivot, 19, 0, 4, 9, 4, ALLOY)
        b.box(pivot, 28, 0, 10, 8, 10, BLUE)
        b.box(pivot, 36, 0, 12, 6, 40, BLUE)
        b.box(s*(end-4), 36, 0, 8, 6, 40, IRON)
        b.box(0, 36, 24*s, 2*end, 6, 8, BLUE)
        for x in (-half, half):
            b.stud(x, DECK, 24*s)

        if v == 1:
            # Steel end plates sit flush between the two bolsters and headstocks.
            b.box(s*(half-1), 39, 0, 22, 3, 40, ALLOY)
        elif v == 2:
            for x in (half-32, half-6, half+4):
                b.box(s*x, 38, 0, 6, 4, 40, TIMBER)
        elif v == 3:
            for z in (-10, 10):
                b.box(s*(half-1), 36, z, 22, 6, 5, IRON)
        elif v == 4:
            for x in range(-half, half+1, 24):
                b.box(x, 37, 30*s, 4, 22, 4, IRON)
        elif v == 5:
            b.box(s*(end-3), DECK, 0, 4, 18, 56, BLUE)
            b.box(s*(end-3), DECK+18, 0, 6, 2, 56, IRON)
        elif v == 6:
            b.box(0, 37, s*29, 2*end, 4, 2, IRON)
            for y in (36, 41):
                b.box(0, y, s*30, 2*end, 1, 4, ALLOY)
            b.box(s*(half-30), 36, 0, 6, 6, 40, IRON)
        elif v == 7:
            b.box(0, 38, s*30, 2*end, 12, 4, BLUE)
            b.box(0, 50, s*30, 2*end, 2, 4, ALLOY)
