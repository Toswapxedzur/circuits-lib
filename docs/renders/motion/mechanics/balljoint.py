"""Ball studs and sockets. The lower peg fits the eye of each suspension arm.

Compression housing, rolled rim and dust boot
https://www.moogparts.com/technical/bulletins/tech-tips/Tips-for-Installing-MOOG-Compression-Loaded-Ball-Joints.html
Plain and shouldered studs
https://live-catalog.jwwinco.com/pdf/winco/US/71802.pdf#page=1
"""
from math import sqrt,cos,sin,radians
import rims
from materials import IRON, ALLOY, RUBBER, ORANGE

BASE = 'loose'
EYE = (50, 33, 100)
NAMES = ('Open cup', 'Dust boot', 'Bolt flange', 'Low profile',
         'Rolled lip', 'Bellows', 'Pinch stud', 'Square block')


def cap(b, radius, hole, y, mat, top):
    """Join a square stud to an octagon, cutting only along its four bevels."""
    extent = radius*sqrt(2)
    for i in range(radius):
        for j in range(radius):
            if max(i, j) < hole or i+j >= extent:
                continue
            remaining = extent-i-j
            pieces = [[(0,0), (1,0), (1,1), (0,1)]]
            if remaining < 1:
                pieces = [[(0,0), (remaining,0), (remaining,0), (0,remaining)]]
            elif remaining < 2:
                a = remaining-1
                pieces = [[(0,0), (1,0), (1,a), (a,1)],
                          [(0,0), (a,1), (a,1), (0,1)]]
            for side in range(4):
                shade = (3,4,5,4)[side] if top else 1
                for polygon in pieces:
                    points = []
                    for u, v in polygon:
                        x, z = i+u, j+v
                        for _ in range(side):
                            x, z = z, -x
                        points.append([round(x,6), y, round(z,6)])
                    if top:
                        points = [points[0], points[3], points[2], points[1]]
                        if points[2] == points[3]:
                            points[2] = points[1]
                    b.quad(points, rims.assemble.sprite([[rims.compose.rgba(mat.split()[shade])]], 'quad'))


class Vertical:
    def __init__(self, b):
        self.b = b

    def quad(self, points, sprite):
        self.b.quad([[-x,y,round(z-20,6)] for x,z,y in points], sprite)


def draw(b, v):
    # Each layer is a flat radius, height and material. Only reveal the
    # annulus between successive diameters, keeping the seams closed.
    ball = [(5,2,ALLOY), (4,2,ALLOY), (3,1,ALLOY)]
    profiles = (
        [(5,2,IRON), (6,3,IRON)] + ball,
        [(6,3,IRON), (7,2,RUBBER), (6,2,RUBBER), (4,1,RUBBER), (3,1,ALLOY)],
        [(6,2,IRON), (5,1,RUBBER)] + ball,
        [(5,2,IRON), (4,2,ALLOY), (3,1,ALLOY)],
        [(5,4,IRON), (7,2,IRON), (6,1,ALLOY), (5,1,RUBBER)] + ball,
        [(5,2,IRON), (6,2,RUBBER), (4,1,RUBBER), (6,2,RUBBER),
         (4,1,RUBBER), (5,1,RUBBER), (3,1,ALLOY)],
        [(6,4,IRON), (5,1,RUBBER)] + ball,
        [(5,1,RUBBER)] + ball,
    )
    b.box(0, 13, 0, 6, 4, 6, ORANGE)
    y = 17
    if v == 2:
        b.box(0, y, 0, 12, 2, 20, ALLOY)
        y += 2
        for s in (-1, 1):
            b.box(0, y, 8*s, 2, 2, 2, IRON, up='65 32')
    elif v == 7:
        b.box(0, y, 0, 12, 5, 12, IRON)
        y += 5

    axis = Vertical(b)
    layers = profiles[v]
    if v not in (2, 7):
        cap(b, layers[0][0], 3, y, layers[0][2], False)
    for i, (radius, h, mat) in enumerate(layers):
        for k in range(8):
            rims.wall(axis, k, radius, y, y+h, mat)
        y += h
        if i+1 < len(layers):
            other, _, next_mat = layers[i+1]
            for r in range(max(radius,other), min(radius,other), -1):
                for k in range(8):
                    rims.band(axis, k, r, y, radius>other, mat if radius>other else next_mat,
                              lambda col: 4 if radius>other else 1)
    cap(b, 3, 0 if v==0 else 2, y, ALLOY, True)
    if v==0:
        # Show the exposed ball in a bent pose with the foot of the pin
        # buried in the crown. Rotate the original six pixel planes together.
        a=radians(25)
        class Pin:
            def quad(self, points, sprite):
                b.quad([[x*cos(a)+(h-y)*sin(a), y+(h-y)*cos(a)-x*sin(a),z]
                        for x,h,z in points],sprite)
        start=len(b.data['quads'])
        b.blade(0,y-2,0,4,9,4,ALLOY,0,up='6554 5443 5443 4332')
        faces=b.data['quads'][start:]
        del b.data['quads'][start:]
        for face in faces:Pin().quad(face['corners'],face['sprite'])
        return
    if v == 6:
        b.box(0, y, 0, 4, 3, 4, ALLOY)
        b.box(0, y+3, 0, 2, 2, 2, IRON)
        y += 5
    b.box(0, y, 0, 4, 3 if v==6 else 6, 4, ALLOY, up='6554 5443 5443 4332')
