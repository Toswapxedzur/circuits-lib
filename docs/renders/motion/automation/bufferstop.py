"""End-of-track stops facing +X. A red beam marks the end of the siding.
Fixed frames and painted timber beams, section 11.1.1
https://assets.publishing.service.gov.uk/media/606444888fa8f515b28f4c53/MOD_UK_Rly_PW_DM_-_issue_5_final_v3.pdf#page=111
Frame, central impact plate and hydraulic rams
https://www.atsb.gov.au/investigations/ro-2018-004
https://www.oleoint.com/railway/buffer-stops/
"""
from materials import ALLOY, BLUE, IRON, RUBBER

BASE = 'blue'
EYE = (100, 47, 57)
NAMES = ('Stop beam', 'Twin pads', 'Centre pad', 'Split heads',
         'Twin rams', 'Centre ram', 'Concrete stop', 'Double beam')
RAILS = (-19.5, 19.5)
CONCRETE = '4B5261 707886 93989B B2B4AF CBCCC5 E4E2D8 F6F5EB'


def beam(b, z, y, length, height):
    face = ['4'*length] + ['3'*(length-1)+'2']*(height-2) + ['2'*length]
    b.box(2, y, z, 4, height, length, 'red', east=face,
          up=['5443']*length, south=['4332']*(height-1)+['2221'])


def buffer(b, z, width, hydraulic):
    # Each pad bears directly on the beam or on a short sliding piston.
    if hydraulic:
        b.box(7, 26, z, 6, 8, 8, IRON, south=['4'*6]+['3'*6]*6+['2'*6])
        b.box(12, 28, z, 4, 4, 4, ALLOY, south='5555 4444 3333 2222')
    x = 14 if hydraulic else 4
    b.box(x+1.5, 26, z, 3, 8, width, RUBBER,
          east=['5'*width]+['4'+'3'*(width-2)+'2']*6+['2'*width])


def draw(b, v):
    # Blue transverse foot for a separate board slot beyond the final tie.
    b.box(0, 4, 0, 16, 3, 48, BLUE, east=['4'*48, '3'*48, '2'*48])
    if v == 6:
        b.box(-3, 7, 0, 10, 17, 46, CONCRETE, east=['3'*46]*16+['2'*46])
        b.box(-4, 24, 0, 8, 12, 46, CONCRETE, east=['3'*46]*12)
        beam(b, 0, 26, 48, 8)
        buffer(b, 0, 22, False)
        return

    for z in RAILS:
        b.box(-2, 7, z, 18, 3, 9, IRON)
        b.box(-3, 10, z, 6, 24, 7, IRON, east=['4333332']*24)
        b.box(-8, 10, z, 4, 8, 5, IRON)
    if v == 3:
        for z in RAILS:
            beam(b, z, 24, 13, 10)
            buffer(b, z, 11, False)
    elif v == 7:
        for y in (20, 28):
            beam(b, 0, y, 50, 6)
    else:
        beam(b, 0, 26, 50, 8)
        if v in (1, 4):
            for z in RAILS:
                buffer(b, z, 11, v == 4)
        if v in (2, 5):
            buffer(b, 0, 16, v == 5)
