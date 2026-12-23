"""Roof collectors on the power strip. Diamond and single-arm frames lift
a transverse carbon contact strip. Drooping horns guide the wire onto it.
https://www.railway-technical.org/etracp.shtml
https://www.schunk-group.com/transit-systems/en/products/pantographs-rail
https://www.mersen.com/sites/default/files/medias/files/2024-09/current-collection-technical-guide-mersen-EN-1601.pdf#page=4
"""
from math import hypot
from materials import ALLOY, CHALK, IRON, RUBBER

BASE = 'red'
EYE = (40, 32, 100)
NAMES = ('Diamond', 'Single arm', 'Tall diamond', 'Twin strips',
         'Reverse arm', 'Broad diamond', 'Forked arm', 'Low bow')


def link(b, start, end, z, depth, metal):
    # Integer-length diagonals keep the face grid at full resolution.
    # The ends seat inside the solid knuckles, clear of their outside faces.
    (x, y), (u, v) = sorted((start, end))
    length = int(hypot(u-x, v-y))
    assert length**2 == (u-x)**2 + (v-y)**2
    c, s = (u-x)/length, (v-y)/length
    span = length-2
    b.box(0, 4, z, span, 2, depth, metal, south=['4'*span,'3'*span])
    block = b.data['elements'].pop()
    points = []
    for i in range(8):
        a, h = ((i&1)-.5)*span, (i&2)-1
        points.append([(x+u)/2+a*c-h*s, (y+v)/2+a*s+h*c,
                       z+(.5 if i&4 else -.5)*depth])
    order = dict(east=[1,3,7,5], west=[4,6,2,0], up=[6,7,3,2],
                 down=[0,1,5,4], south=[4,5,7,6], north=[1,0,2,3])
    for face, sprite in block['faces'].items():
        b.quad([points[i] for i in order[face]], sprite)


def joint(b, point, depth, width=4):
    x, y = point
    b.box(x, y-2, 0, width, 4, depth, IRON)
    b.box(x, y-1, depth/2+.5, 2, 2, 1, ALLOY)


def bow(b, x, y, width, twin):
    # Crosswise carbon shoes are the highest points of the assembly.
    if twin:
        b.box(x, y, 0, 8, 1, 6, IRON)
        y += 1
    for dx in (-3,3) if twin else (0,):
        b.box(x+dx, y, 0, 3, 2, width+2, ALLOY)
        b.box(x+dx, y+2, 0, 3, 1, width, RUBBER)
        for side in (-1,1):
            b.box(x+dx, y-1, side*(width/2+2), 3, 2, 2, ALLOY)
            b.box(x+dx, y-3, side*(width/2+3.5), 3, 3, 1, IRON)


def draw(b, v):
    # The lower and upper reaches can differ on a single-arm collector.
    # Each pair lists horizontal reach, then rise to the next hinge.
    lower, upper = (
        ((12,9), (12,9)), ((12,9), (9,12)), ((9,12), (9,12)),
        ((12,9), (12,9)), ((15,8), (9,12)), ((15,8), (15,8)),
        ((9,12), (12,9)), ((12,5), (12,5))
    )[v]
    diamond = v in (0,2,5,7)
    direction = -1 if v == 4 else 1
    root = 0 if diamond else -4*direction
    top = root + direction*(lower[0]-upper[0])
    depth = 8 if v == 6 else 6
    for x in (-6,6):
        b.box(x, 4, 0, 4, 3, 6, CHALK)
    b.box(0, 7, 0, 16, 2, 8, IRON)
    foot = root, 11
    head = top, 11+lower[1]+upper[1]
    joint(b, foot, depth)
    joint(b, head, depth)
    for side in (-1,1) if diamond else (direction,):
        elbow = root+side*lower[0], 11+lower[1]
        # Shallow links meet inside a wider knuckle.
        joint(b, elbow, depth, 6 if v in (5,7) else 4)
        link(b, foot, elbow, 0, 2 if diamond else 4, 'red')
        for z in (-2,2) if v == 6 else (0,):
            link(b, elbow, head, z, 2, 'red' if diamond else ALLOY)
    bow(b, top, head[1]+2, (20,20,18,20,18,24,22,16)[v], v in (3,5))
