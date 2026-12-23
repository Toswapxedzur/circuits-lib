"""Long helicopter blades bolted into short metal grips on a vertical mast.

Blade grips, root bolts and spacers
https://www.rcjapan.net/PDFS/SYE12.pdf#page=53
Two through five blades on RC scale helicopters
https://www.flishrc.com/how-to-choose-scale-rc-helicopter-rotor-blade-count/
Contrasting outer markings on the long horizontal blades
https://www.helipoint.at/app/download/13632705/AS-350.pdf#page=1
"""
from math import cos, sin, radians
from materials import ORANGE, ALLOY, IRON, CHALK

BASE = 'loose'
EYE = (35, 114, 100)
NAMES = ('Twin blades', 'Wide twin', 'Three blades', 'Four blades',
         'Five blades', 'Tapered twin', 'Swept triple', 'Wide four')


def socket(b, axis):
    """Sandwich the roots between an orange drive plate and a steel washer.

    The two plates have matching 4 x 4 openings centred on the local origin.
    The front of the hub faces up, outboard or forward, respectively.
    """
    for y, h, mat in ((0, 2, ORANGE), (-3, 1, IRON)):
        for side in (-3, 3):
            for x, z, w, d in ((0, side, 8, 2), (side, 0, 2, 4)):
                if axis == 'y':
                    b.box(x, y, z, w, h, d, mat)
                elif axis == 'x':
                    b.box(y+h/2, z-d/2, x, h, d, w, mat)
                else:
                    b.box(x, z-d/2, -y-h/2, w, d, h, mat)


def arm(b, axis, angle, root, sections, pitch, metal=IRON, pin=0):
    """Rotate the complete pixel rectangles about the blade and shaft axes.

    Each section gives outer radius, chord, chordwise offset and material.
    The flat root starts at radius 3, clear of the square shaft's corners.
    Pitch starts outside both plates, beyond their 4√2 corner radius.
    """
    a, t = radians(angle), radians(pitch)
    c, s = cos(a), sin(a)
    u, v = cos(t), sin(t)
    first = len(b.data['quads'])
    b.blade((3+root)/2, -2, 0, root-3, 2, 3, metal, 0)
    if pin:
        b.blade(root-pin/2, 0, 0, pin, 1, pin, ALLOY, 0)
    tilted = len(b.data['quads'])
    start = root
    for end, chord, offset, mat in sections:
        assert end > start >= 6
        b.blade((start+end)/2, -2, offset, end-start, 2, chord, mat, 0)
        start = end
    for i, face in enumerate(b.data['quads'][first:], first):
        for p in face['corners']:
            x, y, z = p
            if i >= tilted:
                y, z = u*(y+1)-v*z-1, v*(y+1)+u*z
            x, z = c*x-s*z, s*x+c*z
            p[:] = {'y': (x, y, z), 'x': (y, z, x), 'z': (x, z, -y)}[axis]


def draw(b, v, radius=45):
    assert radius >= 24
    socket(b, 'y')
    count = (2, 2, 3, 4, 5, 2, 3, 4)[v]
    chord = (4, 6, 5, 4, 3, 6, 5, 6)[v]
    root = (8, 9, 8, 8, 8, 9, 9, 9)[v]
    blade = (CHALK, 'steel', CHALK, IRON, CHALK, CHALK, 'steel', CHALK)[v]
    tip = 'red' if blade == CHALK else CHALK
    edge = radius-4
    sections = []
    offset = 0
    if v in (5, 6):
        sections.append((radius-12, chord, 0, blade))
        chord -= 2
        offset = 2 if v == 6 else 0
    sections.extend(((edge, chord, offset, blade), (radius, chord, offset, tip)))
    for k in range(count):
        arm(b, 'y', 360*k/count, root, sections, 8, pin=2)
