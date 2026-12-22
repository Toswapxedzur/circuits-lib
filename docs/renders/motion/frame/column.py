"""Loose posts. Both square ends seat four pixels into a support.

Four open slots follow https://8020.net/1010-s.html
Channel and mounting holes follow https://www.revrobotics.com/duo/structure/channel/
"""
from materials import ALLOY, IRON, BLUE

NAMES = ('Square bar', 'Four slots', 'I section', 'Pierced bar',
         'Flanged post', 'Twin rails', 'Round sleeve', 'U channel')


def draw(b, v):
    # The broad reflection on the left of the bar continues across the joints.
    ends = BLUE if v == 5 else IRON if v in (2, 4, 6) else ALLOY
    b.box(0, 24, 0, 6, 4, 6, ends,
          up='666554 655544 555444 554443 544443 444333',
          north='655544 544433 544433 544433', east=['433322'] * 4)
    b.box(0, 4, 0, 6, 4, 6, ends,
          up='655554 544443 544443 544443 544443 433332',
          north='544433 544433 544433 433322', east=['433322'] * 3 + ['322211'])

    if v == 0:
        b.box(0, 8, 0, 6, 16, 6, ALLOY,
              north=['544433'] * 3 + ['655443'] * 3 + ['544433'] * 10,
              east=['433322'] * 16)
    elif v == 1:
        # One continuous recessed groove along each side of the extrusion.
        b.box(0, 8, 0, 4, 16, 4, IRON, north=['2211'] * 16, east=['1110'] * 16)
        for i in (-1, 1):
            for j in (-1, 1):
                # Each lip turns in by a pixel above the recessed web.
                b.box(3.5*i, 8, 2.5*j, 1, 16, 3, ALLOY, north=['5'] * 16, east=['432'] * 16)
                b.box(2*i, 8, 3.5*j, 2, 16, 1, ALLOY, north=['54'] * 16, east=['3'] * 16)
                b.box(2.5*i, 8, 2.5*j, 1, 16, 1, IRON, north=['2'] * 16, east=['1'] * 16)
                x, z = (2.5*i, 1.5*j) if i == j else (1.5*i, 2.5*j)
                b.box(x, 8, z, 1, 16, 1, IRON, north=['2'] * 16, east=['1'] * 16)
    elif v == 2:
        for x in (-3, 3):
            b.box(x, 8, 0, 2, 16, 6, IRON, north=['54'] * 16, east=['433322'] * 16)
        b.box(0, 8, 0, 4, 16, 2, IRON, north=['2332'] * 13 + ['1221'] * 3)
    elif v == 3:
        # Three through holes. Thin stock keeps them legible at an angle.
        for x in (-3, 3):
            b.box(x, 8, 0, 2, 16, 2, ALLOY, north=['54' if x < 0 else '43'] * 16)
        for y, h in ((8, 2), (12, 3), (17, 3), (22, 2)):
            b.box(0, y, 0, 4, h, 2, ALLOY, north=['4443'] * h, up='6554 5443')
    elif v == 4:
        for y in (8, 22):
            b.box(0, y, 0, 8, 2, 8, IRON, north='65554443 43333322', east='43333222 32222111')
        b.box(0, 10, 0, 4, 12, 4, ALLOY,
              north=['3221'] + ['6543'] * 4 + ['5432'] * 7, east=['3322'] * 12)
    elif v == 5:
        for x in (-2, 2):
            b.box(x, 8, 0, 2, 16, 2, ALLOY, north=['65'] * 5 + ['54'] * 11, east=['32'] * 16)
    elif v == 6:
        # Broad flats and stepped shoulders suggest the round spacer at this scale.
        b.box(0, 8, 0, 8, 16, 4, ALLOY, east=['4332'] * 16, north=['54433221'] * 16)
        for i in (-1, 1):
            b.box(0, 8, 2.5*i, 6, 16, 1, ALLOY, north=['554432'] * 16, east=['3'] * 16)
            b.box(0, 8, 3.5*i, 4, 16, 1, ALLOY, north=['5643'] * 6 + ['4532'] * 10,
                  east=['3'] * 16)
    elif v == 7:
        b.box(0, 8, 2, 6, 16, 2, IRON, north=['132221'] * 16)
        for x in (-2.5, 2.5):
            b.box(x, 8, -1, 1, 16, 4, ALLOY, north=['5'] * 16, east=['4332'] * 16)
