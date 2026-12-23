"""Straight and diverging stock rails, switch tongues, throw bar and frog.
https://www.railway-technical.com/infrastructure/track-basics-v2.pdf#page=9
https://railwayengineering.no/chapters/16-switches-and-crossings/
The switch is shown set for the straight route. The transverse link runs in
the space between concrete bearers, with an exposed pin for a point motor.
"""
from math import ceil, cos, radians, sin
from materials import ALLOY, IRON
from railway.track import HEAD
from diamond import PROFILE, strip, tie

BASE = 'loose'
EYE = (13, 152, 100)
NAMES = ('Right fork', 'Left fork', 'Long right', 'Long left',
         'Tight right', 'Tight left', 'Right merge', 'Left merge')


def draw(b, v):
    angle, length, span = ((31, 120, 72), (25, 120, 72),
                           (41, 96, 60), (35, 108, 66))[v//2]
    c, s = cos(radians(angle)), sin(radians(angle))
    toe = 24-span
    # The two tracks use independent orthonormal coordinates. A cut across
    # one is the exact edge of the other, including at the acute crossing.
    def across(distance):
        return lambda z: toe+(distance+c*z)/s

    def along(distance):
        return lambda z: (distance-c*z)/s

    def branch(z, section, start, end):
        strip(b, angle, z, section, start, end, toe)

    for x in range(6-span, span, 12):
        high = 26
        for z in (HEAD, -HEAD):
            u = (x-toe+z*s)/c
            if 0 < u < length+3:
                high = max(high, ceil(u*s+z*c+7))
        tie(b, x, -26, high)
        for z in (-23, -16):
            b.blade(x, 8, z, 2, 1, 2, IRON, 0, up='43 32')
        if x < toe-9 or x > across(26)(23):
            for z in (16, 23):
                b.blade(x, 8, z, 2, 1, 2, IRON, 0, up='43 32')

    for section in PROFILE:
        y, h, d, mat = section
        rim = HEAD+d/2
        strip(b, 0, -HEAD, section, -span, span)
        branch(HEAD, section, along(rim), length)
        # The bar holds the open tongue inside the running rail. Both
        # flangeways remain open through the head and web down to the foot.
        if y == 8:
            strip(b, 0, HEAD, section, -span, span)
        else:
            strip(b, 0, HEAD, section, -span, across(14))
            strip(b, 0, HEAD, section, across(18), span)
        branch(-HEAD, section, along(-13), along(17 if y == 8 else 14))
        branch(-HEAD, section, along(rim), length)

    frog = HEAD*(1+c)/s
    check = (8, 5, 2, IRON)
    strip(b, 0, -12, check, toe+frog-14, toe+frog+14)
    branch(12, check, frog-14, frog+14)

    # The sliding link passes just below the stock rail. Only its projecting
    # square end and drive pin are accessible from outside the rail seat.
    x = toe+12
    b.blade(x, 6, 19.5, 4, 2, 65, ALLOY, 0, up=['6543']*65)
    b.blade(x, 8, 50, 3, 3, 3, 'gold', 0, up='665 554 443')

    # Reflect the entire assembly including the skew cuts, keeping outward normals.
    for q in b.data['quads']:
        for p in q['corners']:
            if v & 1:
                p[2] = -p[2]
            if v >= 6:
                p[0] = -p[0]
        if bool(v & 1) != (v >= 6):
            q['corners'].reverse()
