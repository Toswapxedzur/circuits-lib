"""Two through roads with four frogs and open flange slots.
https://www.railwaywondersoftheworld.com/switches.html
https://mec.edu.in/mvlc/ppt/l_ce/ppt_cee.pdf#page=58
The acute and obtuse intersections share the cast feet. The inner checks
guide the wheels across the breaks in the polished heads.
"""
from math import cos, floor, radians, sin
from materials import ALLOY, IRON
from railway.track import CAST, HEAD

BASE = 'loose'
EYE = (22, 148, 100)
NAMES = ('Square', '75 degrees', '60 degrees', '45 degrees',
         'Long checks', '105 degrees', '120 degrees', '135 degrees')
PROFILE = ((8, 1, 5, IRON), (9, 3, 1, IRON), (12, 2, 3, ALLOY))


def tie(b, x, low=-26, high=26, angle=0):
    """Rectangular concrete bearer, cut short where two tie fields meet."""
    a = radians(angle)
    z = (low+high)/2
    length = high-low
    end = '544443 433332 333322 222221'
    b.blade(x*cos(a)-z*sin(a), 4, x*sin(a)+z*cos(a), 6, 4, length, CAST, angle,
            up=['444433']+['554443']*(length-2)+['444433'], north=end, south=end)


def strip(b, angle, offset, section, left, right, origin=0):
    """Cut both sides of a rail on the lines of the adjoining rails.
    Each end is either a square station or a station function of lateral offset.
    """
    y, h, d, mat = section
    c, s = cos(radians(angle)), sin(radians(angle))

    def cut(end, z):
        return end(z) if callable(end) else end

    length = round(cut(right, offset)-cut(left, offset))
    assert length > 0
    bands = {5:'43323', 1:'3', 3:'543', 2:'43'}[d]
    side = {1:'1', 2:'32', 3:'232', 5:'43321'}[h]
    faces = b.data['quads']
    start = len(faces)
    b.blade(0, y, offset, length, h, d, mat, 0, up=[v*length for v in bands],
            south=[v*length for v in side], north=[v*length for v in side])
    for face in faces[start:]:
        for p in face['corners']:
            z = p[2]
            lo, hi = cut(left, z), cut(right, z)
            assert lo < hi
            u = lo if p[0] < 0 else hi
            p[0], p[2] = origin+c*u-s*z, s*u+c*z


def draw(b, v):
    angle = (90, 75, 60, 45, 90, 105, 120, 135)[v]
    span = 72 if v == 4 else (48, 48, 60, 72)[v % 4]
    c, s = cos(radians(angle)), sin(radians(angle))
    for x in range(6-span, span, 12):
        tie(b, x)
        # Retain the four low clips wherever no crossing rail shares the seat.
        for z in (-23, -16, 16, 23):
            distance = abs(s*x-c*z)
            if abs(distance-HEAD) > 4 and abs(distance-12) > 2.5:
                b.box(x, 8, z, 2, 1, 2, IRON, up='43 32')
    for x in range(6, span, 12):
        # Trim the skew ties to the 52-pixel-wide main road plus a 2 px gap.
        depth = 52 if abs(c) < 1e-8 else min(52, floor(26+((x-3)*s-28)/abs(c)))
        if depth < 10 or (angle == 90 and x < 30):
            continue
        for sign in (-1, 1):
            a = sign * (1 if c >= 0 else -1)
            low, high = (-26, depth-26) if a < 0 else (26-depth, 26)
            tie(b, sign*x, low, high, angle)

    for road in (0, angle):
        # On the X road u*s-z*c is the negative cross-road offset.
        # On the skew road u*s+z*c is the actual X-road offset.
        def at(distance):
            return lambda z: (distance+(c if road == 0 else -c)*z)/s

        for z in (-HEAD, HEAD):
            for section in PROFILE:
                y, h, d, mat = section
                # The X road owns the intersection. Trim the other rail to
                # the exact edge of each layer. Only the foot bridges the slots.
                if y == 8 and road == 0:
                    strip(b, road, z, section, -span, span)
                    continue
                limit = HEAD+d/2 if road else 18
                gap = 17 if y == 8 else 14
                for lo, hi in ((-span, at(-limit)), (at(-gap), at(gap)), (at(limit), span)):
                    strip(b, road, z, section, lo, hi)
        for z in (-12, 12):
            reach = 56 if v == 4 else 34
            for lo, hi in ((at(-reach), at(-22)), (at(22), at(reach))):
                strip(b, road, z, (8, 5, 2, IRON), lo, hi)
