"""Single concrete column with a hammerhead cap (FHWA, figure 43)
https://www.fhwa.dot.gov/bridge/nbis/pubs/nhi23027.pdf#page=91
Newton Cap Railway Viaduct's semicircular sandstone ring and impost bands
https://historicengland.org.uk/listing/the-list/list-entry/1269762
"""
from math import atan2, hypot, pi
from materials import BLUE, ALLOY

NAMES = ('Hammerhead', 'Stone arch')
CONCRETE = '606876 808893 9EA6AD B9BFC2 CBCFCE DDE0DF EFF1EE'
STONE = '675247 886B57 A68769 BF9F7D D7B78F EACFA6 F9E5BF'


def hammerhead(b):
    b.box(0, 4, 0, 16, 3, 32, BLUE)
    for z in (-12, 12):
        b.box(0, 7, z, 4, 1, 4, ALLOY, up='6554 5443 5443 4332')
    b.box(0, 7, 0, 12, 25, 14, CONCRETE,
          east=['4' + '3'*12 + '2']*24 + ['3' + '2'*12 + '1'],
          south=['3' + '2'*11]*25)
    # Keep the face of the cast haunch continuous across the steps.
    for step in range(1, 10):
        depth = 14 + 4*step
        b.box(0, 31+step, 0, 12, 1, depth, CONCRETE,
              east='4' + '3'*(depth-2) + '2', south='2'*12)
    b.box(0, 41, 0, 14, 5, 52, CONCRETE,
          east=['4'*52] + ['3'*52]*3 + ['2'*52])


def stone(z, rise):
    """One light ring of nine wedge stones against darker coursed masonry."""
    radius = hypot(z, rise)
    if radius < 20:
        angle = atan2(z, rise) * 9 / pi
        if abs(angle - round(angle)) > .42:
            return '2'
        return '5' if abs(angle) < .5 else '4'
    if radius < 21 or rise % 5 < 1:
        return '1'
    return '3' if rise % 5 >= 4 else '2'


def arch(b):
    for side in (-1, 1):
        z = side * 21
        b.box(0, 4, side*22, 16, 3, 16, BLUE)  # seats over the ±24 studs
        courses = ['3', '2', '2', '2', '1']*2 + ['3', '2', '2']
        b.box(0, 7, z, 12, 13, 10, STONE, east=[s*10 for s in courses],
              west=[s*10 for s in courses], south=[s*12 for s in courses],
              north=[s*12 for s in courses])
        b.box(0, 20, z, 14, 2, 12, STONE, east=['5'*12, '3'*12])

    # A 32-pixel span with its spring line at y=22. Each run shares one
    # box through the full thickness, leaving the passage open along X.
    for rise, gap in enumerate((16,16,16,16,15,15,15,14,14,13,12,11,10,9,7,4)):
        row = ''.join(stone(i+.5, rise+.5) for i in range(gap, 26))
        for side in (-1, 1):
            b.box(0, 22+rise, side*(26+gap)/2, 12, 1, 26-gap, STONE,
                  east=row[::-side], west=row[::side],
                  north='2'*12, south='2'*12)
    crown = [''.join(stone(abs(i+.5), rise+.5) for i in range(-26, 26))
             for rise in range(20, 15, -1)]
    b.box(0, 38, 0, 12, 5, 52, STONE, east=crown, west=crown)
    b.box(0, 43, 0, 14, 3, 54, STONE, east=['5'*54, '4'*54, '2'*54])


def draw(b, v):
    (hammerhead, arch)[v](b)
