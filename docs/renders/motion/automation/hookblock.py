"""Bottom blocks with the selected 12 px drum and a hook under its crosshead.

De Haan shows single and multiple sheaves and single and ramshorn hooks.
https://www.hhilifting.com/media/pdf/dehaan/LeafletHookblocks_HHI.pdf
The welded cheek plates and spring latch follow industrial crane blocks.
https://www.industrialclutch.com/crane-hooks-and-bottom-blocks.html
"""
import pulley
from materials import ALLOY, IRON, ORANGE
from studies import connected

BASE = 'loose'
EYE = (42, 30, 100)
NAMES = ('Open strap', 'Wide throat', 'Swivel', 'Twin sheaves',
         'Side guards', 'Tapered plates', 'Safety catch', 'Ramshorn')


def sheave(b, z):
    start = len(b.data['elements'])
    first = len(b.data['quads'])
    pulley.draw(b, 0, 6)
    for box in b.data['elements'][start:]:
        for edge in ('from', 'to'):
            box[edge][2] += z
    for face in b.data['quads'][first:]:
        for point in face['corners']:
            point[2] += z


def hook(b, y, v):
    # A single curved forging. The front highlight follows the outer bend.
    if v == 7:
        b.box(0, y-11, 0, 4, 11, 4, ALLOY)
        for s in (-1, 1):
            b.box(s*5, y-11, 0, 6, 3, 4, ALLOY)
            b.box(s*9, y-10, 0, 2, 3, 4, ALLOY)
            b.box(s*10, y-7, 0, 2, 3, 4, ALLOY)
        return
    reach = 9 if v == 1 else 6
    for top, low, left, right in (
            (0, -2, -2, 2), (-2, -4, -4, 1), (-4, -6, -6, -2),
            (-6, -11, -7, -3), (-11, -13, -6, -2),
            (-13, -15, -4, reach-1), (-15, -16, -2, reach-3),
            (-11, -13, reach-4, reach), (-8, -11, reach-2, reach+1),
            (-7, -8, reach-1, reach+1)):
        w = right-left
        stripe = '5'+'3'*(w-2)+'2' if top > -13 else ('3' if top == -13 else '2')*w
        b.box((left+right)/2, y+low, 0, w, top-low, 4, ALLOY, south=[stripe]*(top-low))
    if v == 6:
        for i in range(5):
            b.box(1.5+i, y-3-i, 0, 1, 2 if i else 1, 2, ALLOY)


def draw(b, v):
    # One pixel separates each rotating flange from its stationary cheek.
    half = 10 if v == 3 else 5
    for z in ((-5, 5) if v == 3 else (0,)):
        sheave(b, z)
    b.box(0, 18, 0, 4, 4, 2*half+1, IRON)
    for s in (-1, 1):
        z = s*(half+1.5)
        if v == 5:
            for y, width in ((8, 8), (12, 12), (16, 16), (20, 16)):
                b.box(0, y, z, width, 4, 2, ORANGE)
        else:
            width = (6, 10, 6, 8, 16, 0, 8, 10)[v]
            b.box(0, 8, z, width, 16, 2, ALLOY if v == 2 else ORANGE)
        b.box(0, 18, s*(half+3), 4, 4, 1, IRON if v == 2 else ALLOY,
              south='6554 5223 4223 3221')
    b.box(0, 8, 0, 8, 2, 2*half+1, ORANGE)
    if v == 2:
        b.box(0, 6, 0, 6, 2, 6, IRON)
        b.box(0, 4, 0, 8, 2, 8, ORANGE)
    hook(b, 4 if v == 2 else 8, v)
    assert connected(b.data['elements'])
