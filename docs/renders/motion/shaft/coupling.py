"""Square-bore coupling studies, centred on the joint at z = 0."""
import rims
from materials import ALLOY, CHALK, IRON, ORANGE, RUBBER

NAMES = ('Square sleeve', 'Set screws', 'Twin clamps', 'Flange',
         'Flex sleeve', 'Jaw', 'Bellows', 'Oldham')


def liner(b, half):
    """Four continuous orange faces register both shaft ends."""
    for s in (-1, 1):
        end = '655443' if s > 0 else '433222'
        b.box(0, 22 if s > 0 else 17, 0, 6, 1, 2*half, ORANGE,
              south=end, north=end, up=['655443']*(2*half))
        side = '3 3 2 2' if s > 0 else '5 4 4 3'
        b.box(s*2.5, 18, 0, 1, 4, 2*half, ORANGE, south=side, north=side)


def jacket(b, z, depth, mat, radius=4):
    """Close octagonal shells directly against the four orange liner faces."""
    if radius>4:
        rims.ring(b,radius,3,z-depth/2,z+depth/2,mat,'flange',lining=False)
        return
    for s in (-1,1):
        edge=('5' if s>0 else '2')*8
        b.box(0,23 if s>0 else 16,z,8,1,depth,mat,
              up=['65555554']*depth,south=edge,north=edge)
        b.box(s*3.5,17,z,1,6,depth,mat,east=[c*depth for c in '433221'])


def draw(b, v):
    liner(b, (7, 9, 10, 8, 10, 8, 11, 9)[v])
    if v == 0:
        jacket(b, 0, 12, ALLOY)
    elif v == 1:
        jacket(b, 0, 16, IRON)
        for z in (-5, 5):
            b.box(0, 24, z, 4, 2, 4, ALLOY, up='6554 5003 4003 4332')
    elif v == 2:
        jacket(b, 0, 8, IRON)
        for s in (-1, 1):
            jacket(b, s*6.5, 5, ALLOY, 6)
    elif v == 3:
        for s in (-1, 1):
            jacket(b, s*4.5, 5, ALLOY)
            jacket(b, s, 2, IRON if s < 0 else ALLOY, 7)
    elif v == 4:
        jacket(b, 0, 8, RUBBER)
        for s in (-1, 1):
            jacket(b, s*6.5, 5, IRON, 5)
    elif v == 5:
        # Two opposing pairs of jaws reach past the centre. The dark insert
        # projects between their tips and the other hub.
        for s in (-1, 1):
            jacket(b, s*5, 4, ALLOY, 5)
            b.box(0, 23 if s > 0 else 15, -.5, 6, 2, 5, ALLOY)
            b.box(0, 23 if s > 0 else 15, 2.5, 6, 2, 1, RUBBER)
            b.box(s*4, 17, .5, 2, 6, 5, IRON)
            b.box(s*4, 17, -2.5, 2, 6, 1, RUBBER)
    elif v == 6:
        for s in (-1, 1):
            jacket(b, s*8, 4, IRON, 6)
        rims.ring(b,5,3,-6,6,ALLOY,lining=False)
        for z in (-4, 0, 4):
            rims.ring(b, 6, 5, z-1, z+1, ALLOY, 'tread', lining=False)
    elif v == 7:
        # The white sliding disc keys into perpendicular slots in the hubs.
        jacket(b, 0, 4, CHALK, 6)
        for s in (-1, 1):
            jacket(b, s*5, 6, IRON)
            b.box(0, 24 if s > 0 else 15, -3, 4, 1, 2, CHALK)
            b.box(s*4.5, 18, 3, 1, 4, 2, CHALK)
