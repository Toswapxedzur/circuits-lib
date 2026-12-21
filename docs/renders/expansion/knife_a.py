"""Brass knife switches with insulated handles."""
from math import cos, sin, radians

NAMES = ('Straight grip', 'Thumb cap', 'Short throw', 'T handle')


def tilt(b, pivot, degrees, *box, **faces):
    """Turn a painted prism about the transverse pin through (x, y)."""
    x, y = pivot
    c, s = cos(radians(degrees)), sin(radians(degrees))
    start = len(b.data['quads'])
    b.blade(*box, 0, **faces)
    def turn(px, py, z):
        dx, dy = px - x, py - y
        return [x + c*dx - s*dy, y + s*dx + c*dy, z]
    for face in b.data['quads'][start:]:
        face['corners'] = [turn(*p) for p in face['corners']]


def draw(b, v, active, grip=None):
    # Both forks straddle the single narrow blade. The hinge is marked
    # by a flush steel pin on the outer faces.
    x, y, catch, end, opening = (
        (-6, 8, 3,  5.5, 42),
        (-7, 8, 4,  8.5, 36),
        (-5, 9, 2,  4.5, 46),
        ( 6, 8,-4, -6.5, 44),
    )[v]
    direction = 1 if x < 0 else -1
    for post in (x, catch):
        base = 6 if v == 2 else 5
        b.box(post, 4, 0, 5, base-4, 5, 'iron' if v == 2 else 'gold')
        height = y + 2 - base
        for side in (-1, 1):
            art = {}
            if post == x:
                face = ['432','433','332','332'] + ['222']*(height-4)
                face[1:3] = ['4ss','3tt']
                art['south' if side == 1 else 'north'] = (
                    face, {'s':'D6E6F4', 't':'758AA5'})
            b.box(post, base, side, 3, height, 1, 'gold', **art)

    pivot = x, y
    angle = 0 if active else direction*opening
    start = x - direction*1.5
    width = int(abs(end-start))
    # One continuous glint runs along the cutting edge.
    tilt(b, pivot, angle, (start+end)/2, y-1, 0, width, 2, 1, 'gold',
         south=['5'*(width//3)+'4'*(width-width//3), '3'*width])
    if v == 1:
        tilt(b, pivot, angle, end-1.5, y+1, 0, 3, 1, 1, 'gold')
        tilt(b, pivot, angle, end-1.5, y+2, 0, 4, 2, 5, 'red')
    else:
        length, depth = ((3,3), None, (4,5), (2,7))[v if grip is None else grip]
        tilt(b, pivot, angle, end+direction*length/2, y-2, 0,
             length, 4, depth, 'red')
