"""RC swashplate, shown level around a vertical 4 px mast.

Align 450SA, elevator ball with anti-rotation post and outer servo arms
https://www.vrhc.co.uk/images/RC_Helicopters/Taiwan/Align/TREX-450/trex450sa.pdf#page=35
Bergen Intrepid, nested races, central ball sleeve and four outer bosses
https://www.vrhc.co.uk/images/RC_Helicopters/USA/Bergen/Intrepid60.pdf#page=62

The dark race separates the stationary lower arms from the rotating pitch
horns. A 6 px opening continues through the sleeve at every level.
"""
from materials import ALLOY, BLUE, CHALK, IRON, ORANGE, RUBBER

BASE = 'loose'
EYE = (48, 88, 100)
NAMES = ('Twin horns', 'Long guide', 'Four links', 'Low profile',
         'Offset arms', 'Tall sleeve', 'Guide fork', 'Pitch rods')


def plate(b, y, height, radius, material, cut=0):
    """Cut the bore and clip the four outside corners of the race."""
    for s in (-1, 1):
        b.box(s*(radius+3)/2, y, 0, radius-3, height, 6, material)
        if radius-3 > cut:
            b.box(0, y, s*(radius+3-cut)/2, 2*radius, height, radius-3-cut, material)
        if cut:
            b.box(0, y, s*(radius-cut/2), 2*(radius-cut), height, cut, material)


def draw(b, v):
    # Lower servo connections. Two side balls are set forward on the
    # staggered linkages. The rear arm carries the anti-rotation pin.
    r = (7, 6, 7, 6, 7, 6, 7, 7)[v]
    dz = (0, -2, 0, 0, -4, -2, 0, -2)[v]
    h = 2 if v in (1, 3, 5) else 3
    plate(b, -h, h, r, ORANGE, 2)
    for s in (-1, 1):
        reach = 3 if v == 4 else 2
        b.box(s*(r+reach/2), -h, dz, reach, h, 4, ORANGE)
        b.box(s*(r+reach+.5), -2, dz, 1, 1, 1, IRON)
        b.box(s*(r+reach+2), -2.5, dz, 2, 2, 2, ALLOY)
    if v in (2, 5):
        b.box(0, -h, -r-1, 4, h, 2, ORANGE)
        b.box(0, -2, -r-3, 2, 2, 2, ALLOY)
    b.box(0, -h, r+1, 4, h, 2, ORANGE)
    guide = 6 if v in (1, 6) else 3
    b.box(0, -2, r+2+guide/2, 2, 2, guide, ALLOY)
    if v == 6:
        for s in (-1, 1):
            b.box(s*2, -6, r+6, 2, 8, 2, BLUE)
        b.box(0, -8, r+6, 6, 2, 2, BLUE)

    # Raised inner plate and opposing pitch links. Place the link buttons
    # clear of the central sleeve even on the smallest plate.
    plate(b, 0, 1, r-1, RUBBER, 1)
    top = 1 if v == 3 else 2
    plate(b, 1, top, 5, CHALK, 1)
    plate(b, 1+top, 3 if v == 5 else 1, 4, ALLOY)
    directions = [(1, 0), (-1, 0)]
    if v in (1, 4):
        directions = [(0, 1), (0, -1)]
    elif v in (2, 6):
        directions += [(0, 1), (0, -1)]
    for dx, dz in directions:
        length = 2 if v in (3, 6) else 4
        b.box(dx*(5+length/2), 1, dz*(5+length/2),
              length if dx else 4, top, length if dz else 4, CHALK)
        x, z = (4+length)*dx, (4+length)*dz
        b.box(x, 1+top, z, 2, 1, 2, IRON)
        if v == 7:
            b.box(x, 2+top, z, 2, 5, 2, ALLOY)
            b.box(x, 7+top, z, 3, 2, 3, RUBBER)
        else:
            b.box(x, 2+top, z, 3, 2, 3, ALLOY)
