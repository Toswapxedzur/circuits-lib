"""Pitched blades on a nose-mounted propeller, thrust axis along -Z.

RC trainer, warbird and turboprop blade counts and hub arrangements
https://www.rcmodelaircraft.com.au/radio-control/rc-planes/accessories/propellers-adapters-spinners/propellers/fms-propellers/
Blade pitch and model airplane propeller proportions
https://cdn.rc-airplane-world.com/propeller-size
"""
from materials import CHALK, IRON
from mainrotor import socket, arm

BASE = 'loose'
EYE = (38, 28, -100)
NAMES = ('Trainer', 'Broad twin', 'Sport triple', 'Four blades',
         'Five blades', 'Slim twin', 'Clipped triple', 'Paddle four')


def draw(b, v, radius=19):
    assert radius >= 15
    socket(b, 'z')
    count = (2, 2, 3, 4, 5, 2, 3, 4)[v]
    chord = (5, 7, 5, 4, 4, 3, 6, 6)[v]
    blade = ('steel', CHALK, CHALK, 'steel', IRON, CHALK, IRON, 'steel')[v]
    tip = 'red' if blade == CHALK else CHALK
    sections = []
    if v in (0, 1, 2, 4):
        sections.append((radius-5, chord, 0, blade))
        chord -= 2
    elif v == 7:
        sections.append((radius-7, 4, 0, blade))
    sections.extend(((radius-2, chord, 0, blade), (radius, chord, 0, tip)))
    for k in range(count):
        arm(b, 'z', 24+360*k/count, 6, sections, 25, metal=blade)
