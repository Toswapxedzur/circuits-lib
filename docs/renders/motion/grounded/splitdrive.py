"""Closed final drives. One pinion nose faces +X, two half shafts leave along Z.

The Mustang IRS housing carries a short input flange ahead of the two
axle bearings and a separate cast rear cover.
https://www.performanceparts.ford.com/part/M-4001-88355B
https://performanceparts.ford.com/part/M-4033-G4
The Axial AR45 carries the bearings out into longer axle tubes.
https://www.rcfox.de/en/AXI-3889-Axial-AR45-Rear-Axle-Housing-with-Differential-Cover-SCX10-III

The orange input collar and square steel stubs are CircuitsLib fittings.
"""
import rims
from materials import ALLOY, IRON, ORANGE, RUBBER

BASE = 'loose'
EYE = (100, 95, 54)
NAMES = ('Cast case', 'Wide cover', 'Axle tubes', 'Short nose',
         'Split case', 'Deep cover', 'Pinion flange', 'Stepped nose')


class AlongX:
    """Turn the octagon grid about Y while retaining its winding."""
    def __init__(self, b):
        self.b = b

    def quad(self, points, art):
        self.b.quad([[z, y, -x] for x, y, z in points], art)


def profile(b, start, sections, rear=False):
    """Each station gives the end, apothem and metal of one casting section.

    Draw only the exposed steps between adjacent octagons. A tube root
    is open where it sinks into the side of the main casting.
    """
    for k in range(8):
        z = start
        radius = 3 if rear else sections[0][1]
        metal = sections[0][2]
        shade = (2, 3, 4, 5, 4, 3, 2, 2)[k]
        for end, r, mat in (*sections, (None, 3, RUBBER)):
            for ring in range(max(radius, r), min(radius, r), -1):
                colour = shade - int(ring < max(radius, r))
                rims.band(b, k, ring, z, radius > r,
                          metal if radius > r else mat, lambda i: colour)
            if end is None:
                break
            rims.wall(b, k, r, z, end, mat)
            radius, metal, z = r, mat, end
        # The dark bearing seat leaves room for the corners of a 4 px bar.
        rims.wall(b, k, 3, z, start, RUBBER)


def draw(b, v):
    # All cases have a flat band across X = -5..5 to receive the two
    # matching output bosses. The contact depth covers the sloped flats.
    radius = (8, 9, 8, 7, 8, 8, 9, 9)[v]
    metal = ALLOY if v in (3, 4, 7) else IRON
    cover = IRON if metal == ALLOY else ALLOY
    start = (-8, -9, -8, -7, -8, -11, -8, -9)[v]
    back = [(-5, radius, cover)]
    if v in (1, 4):
        back = [(-7, radius-1, cover), (-5, radius+1, cover)]
    elif v == 5:
        back = [(-8, 6, cover), (-5, radius, cover)]

    nose = (
        [(10, 5, IRON), (12, 5, ORANGE)],
        [(9, 6, IRON), (12, 4, ORANGE)],
        [(10, 4, IRON), (12, 4, ORANGE)],
        [(8, 5, ORANGE)],
        [(8, 7, IRON), (11, 5, ORANGE)],
        [(10, 5, IRON), (12, 4, ORANGE)],
        [(11, 4, IRON), (13, 6, ORANGE)],
        [(8, 7, ALLOY), (11, 5, IRON), (14, 4, ORANGE)],
    )[v]
    profile(AlongX(b), start, [*back, (5, radius, metal), *nose], rear=True)
    # Close the recessed centre of the rear lid under its octagonal lip.
    b.box(start+2, 17, 0, 2, 6, 6, cover)

    cut = '6554 5443 4332 3221'
    length = 24 - 5
    b.box(5+length/2, 18, 0, length, 4, 4, ALLOY,
          up=[c*length for c in '6554'], south=[c*length for c in '4332'],
          east=cut)
    tubes = (
        [(11, 5, IRON), (12, 4, ALLOY)],
        [(13, 5, IRON)],
        [(15, 4, IRON), (17, 5, ALLOY)],
        [(10, 4, IRON)],
        [(12, 5, ALLOY), (14, 5, IRON)],
        [(11, 4, ALLOY)],
        [(12, 5, IRON), (14, 4, ALLOY)],
        [(12, 4, IRON)],
    )[v]
    for sign in (-1, 1):
        # Rotate the far housing by half a turn about Y. Both outboard
        # ends then have outward normals and an unobstructed square cut.
        first = len(b.data['quads'])
        profile(b, radius-3, tubes)
        if sign < 0:
            for face in b.data['quads'][first:]:
                face['corners'] = [[-x, y, -z] for x, y, z in face['corners']]
        length = 24-radius
        b.box(0, 18, sign*(radius+length/2), 4, 4, length, ALLOY,
              up=['6554']*length, east=[c*length for c in '4332'],
              north=cut, south=cut)
