"""Three-phase outrunner with a vented bell and a fixed copper stator.
https://chinadrone.com/products/emax-rs2205/
https://fjp.at/projects/fpv/motor
The three phase leads become the front row of snaps. The prop shaft takes the
series square drive. The bell and its bridge turn with the shaft.
"""
from math import hypot

import rims
from materials import ALLOY, IRON, RUBBER
from studies import connected

BASE = 'radio:orange'
EYE = (43, 89, 100)
NAMES = ('Open bell', 'Tall can', 'Low profile', 'Wide rotor',
         'Raised skirt', 'Twin bars', 'Thick rim', 'Long shaft')
Z = -6  # Shaft one full stud pitch behind the phase contacts.


def bell(b, radius, bore, low, high, metal):
    # Lay the selected octagonal rim on its back, normal along +Y.
    first = len(b.data['quads'])
    rims.ring(b, radius, bore, low, high, metal)
    for face in b.data['quads'][first:]:
        for p in face['corners']:
            p[:] = p[0], p[2], Z + 20 - p[1]


def draw(b, v, shaft=10):
    radius, height, skirt, bars, metal = (
        (10, 7, 2, 2, RUBBER), (9, 12, 2, 3, IRON),
        (10, 5, 1, 3, ALLOY), (11, 5, 3, 4, ALLOY),
        (9, 9, 5, 2, ALLOY), (11, 9, 3, 2, IRON),
        (11, 8, 3, 3, IRON), (9, 6, 1, 2, RUBBER))[v]
    bore = radius - (2 if v == 6 else 1)
    crown = 6 + height + 1
    b.box(0, 4, Z, 14, 2, 9, 'red' if v in (0, 3, 6) else IRON)
    # A 6 px square bearing clears the corners of the rotating 4 px axle.
    # Each pair of enamel coils winds round the radial stator teeth.
    depth = bore - 5
    assert hypot(3.5, 4 + depth) < bore
    for s in (-1, 1):
        b.box(3.5*s, 6, Z, 1, height, 8, IRON)
        b.box(0, 6, Z+3.5*s, 6, height, 1, IRON)
        r = s*(4 + depth/2)
        for a in (-2, 2):
            b.coil(a, 6, Z+r, 3, height, depth, 'z')
            b.coil(r, 6, Z+a, depth, height, 3, 'x')
    bell(b, radius, bore, 6+skirt, crown+2, metal)
    # The open windows reveal the end turns. The bridge meets each
    # inner flat flush, leaving a pixel above the fixed windings.
    b.box(0, 6, Z, 4, crown-6, 4, ALLOY)
    b.box(0, crown, Z, 6, 2, 6, metal)
    r = (bore+3)/2
    for s in (-1, 1):
        if v != 5:
            b.box(s*r, crown, Z, bore-3, 2, bars, metal)
        b.box(0, crown, Z+s*r, bars, 2, bore-3, metal)
    b.box(0, crown+2, Z, 6, 1, 6, ALLOY if v != 2 else IRON)
    b.box(0, crown+3, Z, 4, shaft + (5 if v == 7 else 0), 4, ALLOY)
    assert connected(b.data['elements'])
