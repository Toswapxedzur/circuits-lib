"""Gravity discharge body. The loaded commodity would rest on sliding bottom gates.

Open steel ballast wagon, gravity outlets and gate controls
https://epsilonsolentek.tr/en/ballast-hopper-wagon/
High coal sides and grain extensions
https://shield.kiwirail.co.nz/content/latest/80281-ROC_Section_1-pdf-en.pdf#page=11
Open hoppers, covered grain cars and roof hatches
https://en.wikipedia.org/wiki/Hopper_car
"""
from materials import BLUE, ALLOY, IRON, ORANGE, CHALK
from flatcar import HALF, cargo_feet

BASE = 'loose'
EYE = (40, 56, 110)
NAMES = ('Open bin', 'Twin bays', 'Low ore bin', 'Ribbed sides',
         'Wide throat', 'High sides', 'Grain hatches', 'Trough lid')
OXIDE = '561F1D 752B22 9D3E29 BC5435 DE7245 F18F5C FFC187'


def rim(b, x, y, length, depth, h, mat, end=3, side=3):
    for s in (-1, 1):
        b.box(x, y, s*(depth-side)/2, length, h, side, mat)
        b.box(x+s*(length-end)/2, y, 0, end, h, depth-2*side, mat)


def chute(b, left, right, outlet, width, mat):
    # Separate steel slide and projecting actuator below a hollow throat.
    b.box(outlet, 0, 0, width, 2, 24, IRON)
    b.box(outlet, 0, 15, 6, 2, 6, ORANGE)
    rim(b, outlet, 2, width, 24, 4, ALLOY)
    # Step the four faces together. Adjacent rings always share at least
    # two pixels of wall, including the shallow side of an offset throat.
    a = outlet-width//2
    c = outlet+width//2
    end_wall = (max(a-left, right-c)+9)//10 + 2
    for i in range(1, 11):
        lo = a + round((left-a)*i/10)
        hi = c + round((right-c)*i/10)
        rim(b, (lo+hi)/2, 6+2*(i-1), hi-lo, 24+2*i, 2, mat, end=end_wall)


def draw(b, v, half=HALF):
    assert half >= 60 and half % 12 == 0
    cargo_feet(b, half)
    span = half-6
    tall = (17, 17, 8, 18, 14, 28, 19, 15)[v]
    mat = CHALK if v in (6, 7) else ALLOY if v in (2, 5) else OXIDE
    for s in (-1, 1):
        b.box(0, 4, s*24, 2*half+8, 4, 8, BLUE)
        for x in (12-half, half-12):
            b.box(x, 8, s*24, 6, 22, 4, IRON)

    if v == 1:
        # Both outlets clear the innermost axle boxes at x = ±19.
        chute(b, -span, 0, -12, 16, mat)
        chute(b, 0, span, 12, 16, mat)
    else:
        chute(b, -span, span, 0, 40 if v == 4 else 28, mat)

    # One continuous open mouth above the taper, even over paired bins.
    rim(b, 0, 26, 2*span, 44, tall, mat, end=4)
    top = 26+tall
    rim(b, 0, top, 2*span+4, 48, 2, IRON, end=5, side=5)
    if v == 3:
        for x in range(24-half, half-23, 12):
            for s in (-1, 1):
                b.box(x, 26, s*23, 3, tall, 2, OXIDE)
    if v == 5:
        rim(b, 0, top-10, 2*span+4, 48, 2, IRON, end=2, side=2)
    if v in (6, 7):
        b.box(0, top+2, 0, 2*span+4, 2, 48, mat)
        hatches = (-half+24, 0, half-24) if v == 6 else (0,)
        for x in hatches:
            length = 24 if v == 6 else 2*span-12
            b.box(x, top+4, 0, length, 1, 16, IRON)
            b.box(x, top+5, 0, length-2, 2, 14, ALLOY)
