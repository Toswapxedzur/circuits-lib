"""A curved switch set for the diverging route, with a straight crossing.
https://railwayengineering.no/chapters/16-switches-and-crossings/
https://peco-uk.com/products/sle1096-peco-streamline-oo-ho-turnout-c75-con-sleeper-tie-med-rad-lh-ele
The curved stock rail and closed point guide the turn. The opposite tongue
is pulled clear of the flange. Common concrete bearers end beyond the frog.
The angles are compressed for board scale. These are static studies.
"""
from math import acos, asin, ceil, cos, dist, floor, radians, sin, sqrt, tan

from diamond import PROFILE, strip, tie
from materials import ALLOY, IRON
from railway.track import HEAD

BASE = 'loose'
EYE = (8, 178, 100)
NAMES = ('Right 30°', 'Left 30°', 'Right 22.5°', 'Left 22.5°',
         'Right 37.5°', 'Left 37.5°', 'Right 45°', 'Left 45°')
# Final angle, radius to the centreline, length of the tangent after the frog.
ROUTES = ((30, 168, 66), (22.5, 204, 54), (37.5, 120, 66), (45, 84, 78))


def sweep(b, z, section, cuts):
    """Carry both edges of the painted section across shared transverse cuts."""
    faces = b.data['quads']
    for i, (left, right) in enumerate(zip(cuts, cuts[1:])):
        length = max(1, round(dist(left[0], right[0])))
        start = len(faces)
        strip(b, 0, z, section, 0, length)
        segment = faces[start:]
        del faces[start:]
        for face in segment:
            corners = face['corners']
            if i and all(p[0] == 0 for p in corners):
                continue
            if i < len(cuts)-2 and all(p[0] == length for p in corners):
                continue
            for p in corners:
                edge = int(p[2] > z)
                p[0], p[2] = (left if p[0] == 0 else right)[edge]
            faces.append(face)


def draw(b, v):
    angle, r, tail = ROUTES[v//2]
    a = radians(angle)
    c, s = cos(a), sin(a)
    # X=0 is the common tangent at the toe. The exit tangent intersects
    # Z=0 at 'origin'. From there the two distances to the frog are equal.
    origin = r*tan(a/2)
    heel = origin
    frog = HEAD*(1+c)/s
    cross = origin+frog
    end = 12*ceil((cross+tail-12)/12)

    def arc(t, z):
        return (r-z)*sin(t), r-(r-z)*cos(t)

    def exit_point(u, z):
        return origin+c*u-s*z, s*u+c*z

    for z in (-HEAD, HEAD):
        assert dist(arc(0, z), (0, z)) < 1e-8
        assert dist(arc(a, z), exit_point(heel, z)) < 1e-8
    for i in range(65):
        t = a*i/64
        assert abs(dist(arc(t, -HEAD), arc(t, HEAD))-39) < 1e-8
    assert dist((cross, HEAD), exit_point(frog, -HEAD)) < 1e-8

    # Extend the rectangular ties steadily out to the curved rail. Once
    # the exits clear each other, cut the first skew ties at the last bearer.
    last = 12*floor((cross+6)/12)+6
    for x in range(-18, end, 12):
        if x <= 0 or x > last:
            high = 26
        elif x < (r-26)*s:
            high = ceil(r-sqrt((r-26)**2-x*x))
        else:
            high = ceil((26+(x-origin)*s)/c)
        tie(b, x, -26, high)
        clips = [-23]
        if x < 0 or x-1 > sqrt((r+22)**2-(r+15)**2):
            clips.append(-16)
        if x < 0 or x > last:
            clips.extend((16, 23))
        for z in clips:
            b.blade(x, 8, z, 2, 1, 2, IRON, 0, up='43 32')
    for step in range(12, tail, 12):
        u = frog+step
        low = max(-26, ceil((27-(u-3)*s)/c))
        high = min(26, floor((origin+(u-3)*c-last-4)/s))
        if high < low+8:
            continue
        first = len(b.data['quads'])
        tie(b, u, low, high, angle)
        for q in b.data['quads'][first:]:
            for p in q['corners']:
                p[0] += origin
        for z in (-23, -16, 16, 23):
            if low < z < high:
                x, h = exit_point(u, z)
                b.blade(x, 8, h, 2, 1, 2, IRON, angle, up='43 32')

    def at_z(height):
        return lambda z: (height-z*c)/s

    def at_offset(offset):
        return lambda z: origin+(z*c-offset)/s

    for section in PROFILE:
        y, _, width, _ = section
        half = width/2
        # The closed point shares a widening crown with the straight stock
        # rail until the two inside edges part. No overlapping top surfaces.
        lo, hi = -HEAD-half, -HEAD+half
        split = acos((r-hi)/(r-lo))
        xsplit = arc(split, lo)[0]
        assert 0 < split < a
        strip(b, 0, -HEAD, section, -24, 0)
        strip(b, 0, -HEAD, section, xsplit, end)
        # Use a common X cut at the split. It touches both child sections
        # exactly, then the two curved edges converge on radial cuts.
        tip = asin(xsplit/(r-hi))
        n = ceil(xsplit/5)
        cuts = [((xsplit*i/n, lo), arc(tip*i/n, hi)) for i in range(n+1)]
        sweep(b, -HEAD, section, cuts)
        n = ceil((a-split)*(r-lo)/5)
        cuts = [(arc(split+(a-split)*i/n, lo), arc(tip+(a-tip)*i/n, hi))
                for i in range(n+1)]
        sweep(b, -HEAD, section, cuts)

        # Continuous curved stock rail on the opposite side.
        lo, hi = HEAD-half, HEAD+half
        strip(b, 0, HEAD, section, -24, 0)
        n = ceil(a*(r-lo)/5)
        sweep(b, HEAD, section, [(arc(a*i/n, lo), arc(a*i/n, hi))
                                for i in range(n+1)])
        strip(b, angle, HEAD, section, heel, frog+tail, origin)

        # Taper the open blade and ease it back onto the straight closure rail.
        cuts = []
        for i in range(9):
            t = i/8
            center = HEAD-6*(1-3*t*t+2*t*t*t)
            d = half*(.2+.8*t)
            cuts.append(((10+36*t, center-d), (10+36*t, center+d)))
        sweep(b, HEAD, section, cuts)

        # The straight road owns the common foot. Cut the flange grooves
        # through the webs and both running surfaces, down to that foot.
        if y == 8:
            strip(b, 0, HEAD, section, 46, end)
        else:
            strip(b, 0, HEAD, section, 46, at_offset(-14))
            strip(b, 0, HEAD, section, at_offset(-18), end)
        strip(b, angle, -HEAD, section, heel, at_z(17 if y == 8 else 14), origin)
        strip(b, angle, -HEAD, section, at_z(HEAD+half), frog+tail, origin)

    check = (8, 5, 2, IRON)
    strip(b, 0, -12, check, cross-14, cross+14)
    strip(b, angle, 12, check, frog-12, frog+14, origin)
    # A single throw rod and square drive pin between adjacent bearers.
    b.blade(12, 6, -11, 4, 2, 52, ALLOY, 0, up=['6543']*52)
    b.blade(12, 8, -35, 3, 3, 3, 'gold', 0, up='665 554 443')

    if v & 1:
        for q in b.data['quads']:
            for p in q['corners']:
                p[2] = -p[2]
            q['corners'].reverse()
