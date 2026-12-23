"""Round load decks with four attachment points on the rotating plate.

https://www.cisco-eagle.com/uploads/Advance-Lifts/Lift-Tilters-Catalog.pdf#page=73
https://docs.vention.com/docs/en/turntable
"""
import rims
from balljoint import cap
from materials import ALLOY, ORANGE
from turntable import Horizontal

NAMES = ('Solid disc', 'Open ring')


def draw(b, v):
    axis = Horizontal(b)
    outer = 16 if v else 13
    # Only the overhang needs a bottom face. The 18 px square drive pad
    # closes the rest of the underside and forms the floor inside the ring.
    cap(b, outer, 9, 28, ORANGE if v else ALLOY, False)
    if not v:
        # The last three pixels near the axis fit a single Cartesian grid.
        cap(b, 3, 0, 31, ORANGE, True)
    for k in range(8):
        if v:
            rims.wall(axis, k, outer, 28, 31, ORANGE, 'tread')
            rims.wall(axis, k, 8, 31, 28, ALLOY)
        else:
            rims.wall(axis, k, outer, 28, 29, ALLOY)
            rims.wall(axis, k, outer, 29, 31, ORANGE, 'tread')
        for r in range(outer, 8 if v else 3, -1):
            shade = 4 + (r == outer) - (v and r == 9)
            def face(i):
                # Small moulded highlights follow each local facet, including
                # the two clipped ends. Stagger each patch around the rim.
                u=i+((3*k+1)%7-3)
                d=outer-r
                if d in (1,2) and -4<=u+d<=0:return shade+1
                if d in (3,4) and 0<=u-d//2<=2:return shade-1
                if d in (6,7) and -2<=u<=0:return shade+1
                return shade
            rims.band(axis, k, r, 31, True, ORANGE, face)

    sites = ((0, -12), (12, 0), (0, 12), (-12, 0)) if v else (
        (-6, -6), (6, -6), (6, 6), (-6, 6))
    for x, z in sites:
        b.stud(x, 31, z)
