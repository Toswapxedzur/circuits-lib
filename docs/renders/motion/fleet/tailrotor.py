"""Short anti-torque blades on the transverse shaft of a tail boom.

Two- and four-blade RC tail rotors with contrasting black and white tips
https://motionrc.com/collections/rotor-blades
Narrow root and dark blades of the AS350 and MD500 tail sets
https://static.modellhubschrauber.ch/pdf/AS350-6.pdf#page=48
"""
from materials import IRON, CHALK
from mainrotor import socket, arm

BASE = 'loose'
EYE = (100, 28, 36)
NAMES = ('Twin paddles', 'Narrow twin', 'Three blades', 'Four blades',
         'Flared twin', 'Wide triple', 'Tapered four', 'Swept twin')


def draw(b, v, radius=12):
    assert radius >= 11
    socket(b, 'x')
    count = (2, 2, 3, 4, 2, 3, 4, 2)[v]
    chord = (4, 3, 3, 3, 3, 6, 5, 4)[v]
    blade = (CHALK, 'black', CHALK, IRON, IRON, CHALK, CHALK, 'black')[v]
    tip = 'red' if blade == CHALK else CHALK
    sections = []
    offset = 0
    if v in (4, 5, 6, 7):
        sections.append((radius-3, chord, 0, blade))
        chord = {4: 5, 5: 4, 6: 3, 7: 4}[v]
        offset = 1 if v in (5,7) else 0
    sections.extend(((radius-2, chord, offset, blade), (radius, chord, offset, tip)))
    for k in range(count):
        arm(b, 'x', 28+360*k/count, 6, sections, 12)
