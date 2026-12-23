"""A bogie-mounted paddle reaching out to a third rail parallel to X.
Hinged paddle and mounting frame
https://hallindustries.com/hall_documents/manuals/Third_Rail_Current_Collector-Brochure.pdf#page=1
Carbon strips and top, bottom or lateral contact
https://www.schunk-group.com/transit-systems/en/products/third-rail-current-collector
https://www.schunk-group.com/transit-systems/en/products/third-rail-current-collectors/3rd-rail-collector-shoe~p6372
"""
from materials import ALLOY, IRON, RUBBER

BASE = 'red'
EYE = (58, 62, 100)
NAMES = ('Single arm', 'Twin arms', 'Wide paddle', 'Split shoe',
         'Long skate', 'Short block', 'Side contact', 'Under rail')
CARBON = '10141B 20232B 2E323B 404550 585F6A 78808A 9BA6B0'


def skate(b, x, length, depth, tips):
    # A replaceable flat brush under a copper carrier. Lift both leading edges
    # to ride the approach ramps in either direction of travel.
    b.box(x, 4, 30, length, 2, depth, CARBON, south=['4'*length, '2'*length])
    b.box(x, 6, 30, length, 2, depth, 'copper', south=['4'*length, '3'*length])
    if tips:
        for s in (-1, 1):
            b.box(x+s*(length//2+1), 5, 30, 2, 2, depth, CARBON)
            b.box(x+s*(length//2+1), 7, 30, 2, 2, depth, 'copper')


def draw(b, v):
    # Keep the two power snaps free. The red strip rides on the vehicle
    # centreline. The conductor sits outboard of the +19.5 running rail.
    b.box(0, 4, 0, 16, 4, 8, RUBBER)
    b.box(0, 8, 0, 16, 6, 8, IRON)
    for x in (-8.5, 8.5):
        b.box(x, 9, 0, 1, 4, 4, ALLOY, east='6554 5433 4332 3221')
    twin = v in (1, 3)
    width = 4 if twin else 14 if v == 2 else 6
    reach = 22 if v in (6, 7) else 28
    for x in ((-6, 6) if twin else (0,)):
        b.box(x, 10, 4+reach/2, width, 3, reach, ALLOY,
              east=['4'*reach, '3'*reach, '2'*reach])
        if v < 6:
            b.box(x, 8, 30, width, 2, 4, IRON)

    if v == 6:
        b.box(0, 6, 25, 6, 4, 2, IRON)
        b.box(0, 5, 27, 24, 8, 2, 'copper')
        b.box(0, 5, 29, 22, 8, 2, CARBON)
    elif v == 7:
        b.box(0, 4, 24, 6, 6, 4, IRON)
        b.box(0, 4, 30, 24, 2, 8, 'copper')
        b.box(0, 6, 30, 22, 2, 6, CARBON)
    elif v == 3:
        for x in (-7, 7):
            skate(b, x, 12, 6, False)
    else:
        length = (24, 28, 24, 0, 36, 16)[v]
        depth = (6, 6, 10, 0, 4, 8)[v]
        skate(b, 0, length, depth, v in (0, 1, 4))
