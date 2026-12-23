"""Uncrewed RC fuselages, nose toward -Z. Wing centre -12, tail centre +36.

Seat a wing at y=5 (low wing -5, raised saddle 9). Stack the tailplane and
fin at y=4 and 6, both at z=length-40.

Square motor firewall, wing saddle, stepped taper and level tail seat
https://www.instructables.com/Build-Classic-RC-Airplanes-With-New-Methods/
Battery bay in the nose, dowelled wing mount and foam fuselage
https://www.flitetest.com/blogs/articles/aileronrc-trainer-plane-scratch-build
"""
from materials import BLUE, CHALK, IRON

BASE = 'loose'
EYE = (104, 68, -56)
NAMES = ('Box trainer', 'Pod and boom', 'Low wing', 'Twin rails',
         'Open bay', 'Raised saddle', 'Slim glider', 'Deep belly')


def draw(b, v, length=76):
    # Lengthen the tail by stud pitches without moving the motor or wing.
    assert 64 <= length <= 136 and (length-76) % 12 == 0
    end = length-36

    def section(front, back, width, bottom, top, mat=CHALK, x=0):
        b.box(x, bottom, (front+back)/2, width, top-bottom, back-front, mat)

    # A square firewall closes the nose. The top of the tail deck is y=4.
    section(-36, -34, 8, -4, 4, BLUE)
    section(end-10, end, 8, 2, 4, BLUE)
    section(end-10, end, 6, -2, 2)

    if v == 4:
        # Tray between two longerons. The open forward end takes the battery.
        section(-34, 0, 12, -5, -3)
        for x in (-5, 5):
            section(-34, 0, 2, -3, 4, x=x)
        section(-2, 0, 8, -3, 4)
    else:
        width = 10 if v == 6 else 12
        keel = (-5, -4, -4, -5, None, -4, -3, -8)[v]
        section(-34, -29, 10, -4, 4)
        section(-29, 0, width, keel, 4)
        if v == 7:
            section(-24, -4, 8, -10, -8)

    if v == 5:
        for z in (-20, -8):
            section(z, z+4, 8, 4, 8)
    # Two crossbars on 12 px pitch leave the centre of the bay accessible.
    for z in (-18, -6):
        y = -6 if v == 2 else 8 if v == 5 else 4
        section(z-2, z+2, 12, y, y+2, BLUE)

    if v in (1, 3, 6):
        section(0, 5, 8, -3, 3)
        if v == 3:
            for x in (-3, 3):
                section(5, end-10, 2, -1, 2, IRON, x)
        else:
            section(5, end-10, 4, -2, 2, IRON if v == 1 else CHALK)
    else:
        section(0, 8, 10, -4 if v != 7 else -6, 4)
        section(8, end-10, 8 if v != 2 else 6, -2, 2)
