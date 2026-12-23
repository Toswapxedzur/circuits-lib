"""Continuous rubber track over an orange square drive and free rollers.

Pololu pairs a drive and return wheel. The Tamiya set adds road wheels.
https://www.pololu.com/product/3033
https://www.pololu.com/product/106
Camso lifts the drive above the road wheels and uses raised rubber lugs.
https://camso.co/content/files/products/PS_AU/2018_CamsoATVUTV_TrackSystems_ATV-R4S_EN.pdf
"""
from math import cos, hypot, pi

import belt
import rims
from materials import ALLOY, CHALK, IRON, ORANGE
from socket_art import seat

BASE = 'loose'
EYE = (43, 46, 100)
NAMES = ('Two drums', 'Centre roller', 'Twin rollers', 'Raised drive',
         'Low nose', 'Three drums', 'High nose', 'Twin idlers')

# x, axle height, distance to tread flat. The first wheel takes the shaft.
LAYOUTS = (
    ((-12, 20, 9), (12, 20, 9)),
    ((-16, 20, 8), (0, 18, 6), (16, 20, 8)),
    ((-20, 20, 8), (-6, 17, 5), (6, 17, 5), (20, 20, 8)),
    ((0, 29, 8), (-14, 15, 6), (0, 14, 5), (14, 15, 6)),
    ((-14, 20, 9), (3, 17, 6), (16, 16, 5)),
    ((-16, 20, 7), (0, 20, 7), (16, 20, 7)),
    ((-15, 20, 8), (0, 17, 5), (15, 23, 7)),
    ((-12, 20, 9), (12, 16, 5), (12, 28, 5)),
)


def edges(wheels):
    # The straight runs touch the convex hull of the roller flats.
    points = set()
    for x, y, r in wheels:
        for i in (-1, 1):
            for j in (-1, 1):
                points.add((x+i*r, y+j*r*rims.K))
                points.add((x+i*r*rims.K, y+j*r))

    def half(sequence):
        stack = []
        for x, y in sequence:
            while len(stack) > 1:
                a, c = stack[-2]
                u, v = stack[-1]
                if (u-a)*(y-c)-(v-c)*(x-a) > 1e-7:
                    break
                stack.pop()
            stack.append((x, y))
        return stack[:-1]

    corners = half(sorted(points)) + half(sorted(points, reverse=True))
    runs = []
    for (a, c), (x, y) in zip(corners, corners[1:]+corners[:1]):
        length = hypot(x-a, y-c)
        runs.append((a, c, (x-a)/length, (y-c)/length, length))
    return runs


def drum(b, x, y, r, drive, material):
    first, start = len(b.data['quads']), len(b.data['elements'])
    bore = 4 if drive else 3
    rims.ring(b, r, bore, -3.5, 3.5, material, 'flange', lining=False)
    for k in range(8):
        rims.wall(b, k, bore, 3.5, 2.5, material)
        rims.wall(b, k, bore, -2.5, -3.5, material)
    if drive:
        seat(b)
    else:
        b.box(0, 17, 0, 6, 6, 5, material)
        b.box(0, 18, 3.5, 4, 4, 2, IRON, south='5443 4332 4332 3221')
        b.box(0, 19, 5, 2, 2, 1, ALLOY, south='65 32')
    for panel in b.data['quads'][first:]:
        for p in panel['corners']:
            p[0] += x
            p[1] += y-20
    for box in b.data['elements'][start:]:
        for key in ('from', 'to'):
            box[key][0] += x
            box[key][1] += y-20


def carrier(b, wheels, width):
    # The fixed carrier sits one pixel behind the belt. A six-pixel
    # aperture clears every angle of the rotating four-pixel square shaft.
    x, y, _ = wheels[0]
    z = -width//2-2.5
    for s in (-1, 1):
        b.box(x, y+4*s-1, z, 10, 2, 2, IRON)
        b.box(x+4*s, y-3, z, 2, 6, 2, IRON)

    left, right = min(w[0] for w in wheels), max(w[0] for w in wheels)
    if left == x:
        level = y
        start = x+5
    else:
        level = wheels[1][1]
        start = left-2
        b.box(x, level+2, z, 4, y-level-7, 2, IRON)
    b.box((start+right+2)/2, level-2, z, right+2-start, 4, 2, IRON)

    for a, c, _ in wheels[1:]:
        if abs(c-level) > 2:
            b.box(a, level+2 if c > level else c-2, z,
                  4, abs(c-level), 2, IRON)
        # The pin meets the back face of the web at z = -2.5.
        b.box(a, c-2, (z+1-2.5)/2, 4, 4, int(-z-3.5), ALLOY)


def draw(b, v):
    wheels = LAYOUTS[v]
    for i, (x, y, r) in enumerate(wheels):
        for a, c, radius in wheels[:i]:
            assert hypot(a-x, c-y) > (r+radius)/cos(pi/8)
        drum(b, x, y, r, i == 0, ALLOY if i == 0 or v in (0, 5) else CHALK)

    runs = edges(wheels)
    width = (10, 12, 10, 12, 10, 14, 10, 12)[v]
    carrier(b, wheels, width)
    for i, edge in enumerate(runs):
        run = belt.Run(b, edge, belt.slope(runs[i-1], edge),
                       belt.slope(edge, runs[(i+1) % len(runs)]))
        run.mark = lambda i: False
        run.band(0, 2, 0, width, belt.RUBBER)
        # Leave one or two blank columns at every bend.
        n = max(1, round(run.count/6))
        step = run.count/n
        for j in range(n):
            pad = min(3, run.count-1)
            if pad:
                run.block(round((j+.5)*step-pad/2), 2, pad, 1, width-2, belt.RUBBER)
