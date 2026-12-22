"""Octagonal bevels. KHK's straight and spiral teeth run from heel to toe
on the sloping rim. Here each step follows the local grid of one octagon flat.
https://khkgears.net/pdf/2023/bevel-gears.pdf#page=2
"""
from itertools import groupby
import rims
from materials import IRON, ALLOY, CHALK
from socket_art import seat
from selected import spoke

BASE = 'loose'
EYE = (65, 43, 100)
NAMES = ('Straight', 'Wide heel', 'Four arms', 'Spiral', 'Flat cone',
         'Long pinion', 'Eight spokes', 'Twin teeth')

# Each successive row specifies the radial and axial drop of the cone,
# followed by the heel and toe widths. The outermost tooth sits at the rear.
PROFILES = (
    (5, 1, 1, 4, 4), (4, 2, 2, 6, 4), (4, 1, 2, 5, 3), (6, 1, 1, 4, 3),
    (4, 2, 1, 5, 3), (5, 1, 3, 4, 3), (5, 1, 2, 6, 4), (4, 1, 2, 3, 2),
)


def tooth(b, k, layers, mat):
    """Close only the exposed portions at the junction of each pair of steps."""
    light = (3, 4, 5, 5, 4, 3, 2, 2)
    def face(coords, w, h, shade):
        rims.panel(b, [rims.pt(k, *p) for p in coords], mat, [[shade]*w]*int(h))
    for i, (left, right, root, tip, back, front) in enumerate(layers):
        depth = front-back
        face([(left,tip,back), (right,tip,back), (right,tip,front), (left,tip,front)],
             right-left, depth, light[k]+1)
        for u, a, c, j in ((left,root,tip,k-2), (right,tip,root,k+2)):
            face([(u,a,back), (u,c,back), (u,c,front), (u,a,front)],
                 tip-root, depth, light[j%8]-1)
        for sign, z in ((1,front), (-1,back)):
            def exposed(u):
                if not 0 <= i+sign < len(layers):
                    return True
                lo, hi, base, end, _, _ = layers[i+sign]
                return r >= base and not (lo <= u < hi and r < end)
            for r in range(root,tip):
                for visible, span in groupby(range(left,right), exposed):
                    if visible:
                        us = list(span)
                        a, c = us[0], us[-1]+1
                        if sign < 0:
                            a, c = c, a
                        face([(a,r+1,z), (c,r+1,z), (c,r,z), (a,r,z)],
                             len(us), 1, light[k]+int(r == tip-1))


def draw(b, v, toe=10):
    seat(b)
    steps, drop, depth, heel_w, toe_w = PROFILES[v]
    back = -(depth*steps)/2
    inner = toe-1
    assert inner >= 9
    mat = CHALK if v == 2 else IRON
    if v in (2, 6):
        rims.ring(b, 5, 3, -2, 2, mat)
        for k in range(0, 8, 2 if v == 2 else 1):
            spoke(b, k, 5, inner, 4 if v == 2 else 2)
    else:
        rims.ring(b, inner, 3, -2, 2, mat, skin=False)
    layers = []
    for i in range(steps):
        r = toe + drop*(steps-1-i)
        z = back + depth*i
        w = round(heel_w+(toe_w-heel_w)*i/(steps-1))
        left = i-4 if v == 3 else (-4 if v == 7 else -(w//2))
        tip = r+3
        assert max(abs(left), abs(left+w)) < r*rims.K
        layers.append((left, left+w, r, tip, z, z+depth))
    for k in range(8):
        # One shell, including the toe, back plate and exposed steps.
        shade = (2, 3, 4, 4, 3, 2, 1, 1)[k]
        rims.wall(b, k, inner, -back, back, mat)
        for r in range(inner+1, layers[0][2]+1):
            rims.band(b,k,r,back,False,mat,lambda u: shade)
        for i, (_, _, r, _, z, front) in enumerate(layers):
            rims.wall(b,k,r,z,front,mat)
            next_r = layers[i+1][2] if i+1 < steps else inner
            for row in range(next_r+1, r+1):
                rims.band(b,k,row,front,True,mat,lambda u: shade)
        tooth(b, k, layers, ALLOY if mat == IRON else mat)
        if v == 7:
            tooth(b, k, [(-c,-a,*row) for a,c,*row in layers], ALLOY)
