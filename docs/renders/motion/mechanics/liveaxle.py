"""A single driven bar turns both wheel seats together.

Go-kart shafts, lock collars and brake discs
https://spidercarts.com/go-kart-rear-axle-setup/
https://www.gopowersports.com/6-live-axle-kit/
The input uses the library's spur gear or belt drive in place of a chain.
"""
import drive
import pulley
import rims
from materials import ALLOY, IRON
from selected import wheel
from socket_art import seat

BASE = 'loose'
EYE = (92, 52, 91)
NAMES = ('Centre gear', 'Belt drum', 'Offset gear', 'Twin belts',
         'Gear and disc', 'Stepped drums', 'Gear and belt', 'Belt and disc')


def brake_disc(b):
    # Same track and spider as the selected cast-block disc brake A.
    seat(b)
    rims.web(b, 6, 1, 'disc', IRON)
    rims.ring(b, 9, 6, -1, 1, ALLOY, 'flange')


def mount(b, part, z):
    start = len(b.data['elements'])
    face = len(b.data['quads'])
    if part == 'gear':
        wheel(b, 8)
    elif part == 'disc':
        brake_disc(b)
    else:
        pulley.draw(b, 0, part)

    # The octagon and the square seat travel as one along the bar.
    for block in b.data['elements'][start:]:
        for corner in ('from', 'to'):
            block[corner][2] += z
    for panel in b.data['quads'][face:]:
        panel['corners'] = [[x, y, t + z] for x, y, t in panel['corners']]


def draw(b, v, span=36):
    # Bearing C centres are three stud intervals apart. Leave the outer
    # 10.5 pixels free for a wheel and its hub beyond each bearing.
    assert span >= 36 and span % 12 == 0
    length = span + 30
    end = '6554 5443 4332 3221'
    b.box(0, 18, 0, 4, 4, length, ALLOY, north=end, south=end,
          up=['5443'] * 12 + ['6554'] * 5 + ['5543'] * (length - 26)
             + ['5544'] * 8 + ['4332'],
          east=['3' * length, '2' * length, '2' * length, '1' * length])

    # Each input fits between the bearings. A disc has room for the
    # separate brake A caliper, extending eight pixels each way.
    layouts = (
        (('gear', 0),),
        ((6, 0),),
        (('gear', 9),),
        ((6, -7), (6, 7)),
        (('gear', -8), ('disc', 6)),
        ((12, -6), (6, 6)),
        ((6, -7), ('gear', 7)),
        ((6, -8), ('disc', 6)),
    )
    for part, z in layouts[v]:
        mount(b, part, z)
    if v == 2:
        # Blackened steel stops at the inboard ends of the bearings.
        for s in (-1, 1):
            start = len(b.data['elements'])
            drive.collar(b, s * (span / 2 - 5.5), 2, IRON, 8)
            for e in b.data['elements'][start:]:
                for corner in ('from', 'to'):
                    e[corner][1] += 4
