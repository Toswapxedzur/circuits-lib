"""Bored worms with flat crests, angled flanks and plain or shouldered ends.

KHK SWG W1 and W2, ground teeth over a dark barrel, one or two starts
https://khkgears.net/pdf/2025/worm-gears.pdf#page=17
VEX worm and square shaft inserts, adapted to the 4 px CircuitsLib drive
https://www.vexrobotics.com/gears.html
"""
from math import ceil, floor, hypot
import rims
from materials import ALLOY, IRON, ORANGE

BASE = 'loose'
EYE = (116, 31, 49)
NAMES = ('Plain sleeve', 'Short barrel', 'Twin start', 'Long hub',
         'Fine pitch', 'Deep cut', 'Twin journals', 'Wide lead')

# Root, tip, crest width, axial pitch, starts, turns per start, rear and front hubs.
PROFILES = (
    (6, 9, 3,  8, 1, 3, 0, 0),
    (8,11, 4, 10, 1, 2, 0, 0),
    (6, 9, 3,  8, 2, 2, 0, 0),
    (7,10, 3,  8, 1, 3, 0, 7),
    (7, 9, 2,  6, 1, 5, 0, 0),
    (5,10, 3, 10, 1, 3, 0, 0),
    (7,10, 3,  9, 1, 2, 5, 5),
    (6, 9, 4, 11, 2, 1, 2, 2),
)


def clip(poly, axis, edge, side):
    """Trim a convex patch at one edge of a pixel."""
    out = []
    for a, c in zip(poly[-1:]+poly[:-1], poly):
        lo, hi = (a[axis]-edge)*side, (c[axis]-edge)*side
        if lo*hi < 0:
            t = lo/(lo-hi)
            out.append(tuple(x+t*(y-x) for x,y in zip(a,c)))
        if hi >= 0:
            out.append(c)
    return out


def facet(b, k, points, shade, glint=False):
    """Lay a square grid along the lead. Only boundary pixels are cut."""
    def delta(a, c):
        return tuple(x-y for x,y in zip(a,c))

    def dot(a, c):
        return sum(x*y for x,y in zip(a,c))

    def unit(a):
        return tuple(x/hypot(*a) for x in a)

    origin = points[0]
    across = unit(delta(points[1], origin))
    last = delta(points[-1], origin)
    up = unit(delta(last, [dot(last, across)*x for x in across]))
    poly = []
    for point in points:
        d = delta(point, origin)
        poly.append((round(dot(d, across), 9), round(dot(d, up), 9)))

    def point(u, v):
        return rims.pt(k, *(round(x+u*y+v*z, 7) for x,y,z in zip(origin,across,up)))

    def cells(poly, axis):
        values = [p[axis] for p in poly]
        for i in range(floor(min(values)), ceil(max(values))):
            cut = clip(clip(poly, axis, i, 1), axis, i+1, -1)
            if len(cut) >= 3:
                yield i, cut

    for row, strip in cells(poly, 1):
        ink = min(6, shade + int(glint and row == 0))
        for col, cell in cells(strip, 0):
            # Two short polished patches on the crest, continuing onto the flank.
            x=(col+row//2+2*k)%11
            value=ink+int(x in (1,2,3))-int(x in (7,8))
            tone=ALLOY.split()[max(0,min(6,value))]
            sprite = rims.assemble.sprite([[rims.compose.rgba(tone)]], 'quad')
            pts = [point(*p) for p in cell]
            if len(pts) == 4:
                b.quad(pts, sprite)
            else:
                for a,c in zip(pts[1:],pts[2:]):
                    b.quad([pts[0],a,a,c], sprite)


def thread(b, phase, root, tip, width, rise, count, slope):
    """Sweep one trapezoid through the eight mitres of each revolution."""
    for i in range(count):
        k = (i+phase) % 8
        z = (i-count/2)*rise

        def section(side, centre):
            def vertex(r, dz):
                return (side*rims.K*r, r, centre+dz)
            return [vertex(root, -width/2-slope), vertex(tip, -width/2),
                    vertex(tip, width/2), vertex(root, width/2+slope)]

        a = section(-1, z)
        c = section(1, z+rise)
        light = (3, 4, 5, 5, 4, 3, 2, 2)[k]
        facet(b, k, [a[1],c[1],c[2],a[2]], light, True)
        # Root and crest edges have different slopes. Split the twisted
        # flanks on a diagonal so both end sections meet exactly.
        for j in (0, 2):
            shade = light-(2 if j == 0 else 1)
            facet(b, k, [a[j],c[j],c[j+1]], shade)
            facet(b, k, [c[j+1],a[j+1],a[j]], shade)
        if i == 0:
            facet(b, k, a, light-1)
        if i == count-1:
            facet(b, k, c[::-1], light-1)


def draw(b, v):
    root, tip, width, pitch, starts, turns, rear, front = PROFILES[v]
    slope = 2 if tip-root >= 4 else 1
    assert width+2*slope < pitch
    lead = pitch*starts
    half = (turns*lead + width + 2*slope + 2)/2
    # The drive liner projects half a pixel beyond the two end faces.
    length = int(2*half) + rear + front + 1
    centre = (front-rear)/2
    for s in (-1, 1):
        b.box(0, 22 if s > 0 else 17, centre, 6, 1, length, ORANGE,
              south='655443' if s > 0 else '433222')
        b.box(s*2.5, 18, centre, 1, 4, length, ORANGE)

    for k in range(8):
        rims.wall(b, k, root, -half, half, IRON)
        light = (2, 3, 4, 5, 4, 3, 2, 2)[k]
        for s, hub in ((-1, rear), (1, front)):
            if hub:
                lo, hi = sorted((s*half, s*(half+hub)))
                rims.wall(b, k, root-1, lo, hi, ALLOY)
            for r in range(4, root+1):
                offset = hub if r < root else 0
                rims.band(b, k, r, s*(half+offset), s > 0,
                          ALLOY if offset else IRON, lambda u: light + int(r == root))
    for start in range(starts):
        thread(b, 4+start*4, root, tip, width, lead/8, turns*8, slope)
