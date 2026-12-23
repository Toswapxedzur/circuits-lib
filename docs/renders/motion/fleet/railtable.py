"""A track bridge on a central pin with end shoes riding a circular rail.

Steel centre pin, ring rail and open or fully floored tables
https://www.zelmeroz.com/album_rail/euro/misc/O%26K-Cat600.pdf#page=22
Flush pit rim, rotating bridge and paired end supports
https://www.uretimpark.com/railway-manufacturing/locomotive-turntable/
"""
from math import hypot, isqrt
from materials import ALLOY, IRON, ORANGE
from railbridge import straight
from railway import track

BASE = 'loose'
EYE = (44, 96, 100)
NAMES = ('Open ring', 'Round pit', 'Side plates', 'Guard rails',
         'Full disc', 'Square pit', 'Walkways', 'Centre deck')


def band(b, y, height, outer, inner, mat, square=False):
    """Pixel ring built from two-pixel strips. Merge equal runs at the poles."""
    def half_width(r, z):
        return isqrt(max(0, r*r-z*z)) if r else 0

    begin = -outer
    previous = None
    for z in range(-outer, outer+2, 2):
        shape = (outer if square else half_width(outer, z+1), half_width(inner, z+1))
        if previous and (shape != previous or z == outer):
            a, c = previous
            depth = z-begin
            runs = [(-a, -c), (c, a)] if c else [(-a, a)]
            for lo, hi in runs:
                w = hi-lo
                b.box((lo+hi)/2, y, begin+depth/2, w, height, depth, mat,
                      up=['4'*w]*depth, south=['3'*w]*(height-1)+['2'*w],
                      east=['3'*depth]*(height-1)+['2'*depth])
            begin = z
        previous = shape


def base(b, v, radius):
    # Fixed ring with a bright wear surface. Leave the centre exposed on the
    # shallow tables, with a cross supporting the bearing from below.
    outside = radius+6
    if v in (1, 3, 5, 7):
        band(b, -18, 4, radius+14, 0, IRON, square=v == 5)
        band(b, -14, 16, radius+14, radius+8, track.CAST, square=v == 5)
    else:
        b.box(0, -18, 0, 2*outside, 4, 10, IRON)
        for s in (-1, 1):
            b.box(0, -18, s*(outside+5)/2, 10, 4, outside-5, IRON)

    band(b, -14, 6, outside, radius-6, ORANGE)
    band(b, -8, 2, radius+4, radius-4, ALLOY)
    # The central thrust surface supports the rotating crosspiece. A 6 × 6
    # window clears the corners of the square 4 × 4 spindle at every angle.
    for s in (-1, 1):
        b.box(s*5.5, -14, 0, 5, 10, 16, ORANGE)
        b.box(0, -14, s*5.5, 6, 10, 5, ORANGE)
    b.box(0, -13, 0, 4, 9, 4, IRON)


def draw(b, v, length=120):
    end = length//2-6
    radius = round(hypot(end, track.HEAD))
    base(b, v, radius)
    straight(b, length)
    top = 1 if v in (4, 7) else 4
    for z in (-track.HEAD, track.HEAD):
        b.box(0, -4, z, length-8, top+4, 9, IRON)
        for s in (-1, 1):
            b.box(s*end, -6, z, 4, 2, 3, IRON)
    b.box(0, -4, 0, 16, top+4, 30, ALLOY)

    if v == 4:
        band(b, 1, 3, radius+4, 0, IRON)
    if v == 7:
        b.box(0, 1, 0, length-6, 3, 52, ALLOY)
        b.box(0, 8, 0, length-6, 2, 24, track.OAK)

    if v in (2, 3, 6):
        # Truncate the walks before the ends so the corners sweep inside
        # the rim. The tie and rail dimensions remain constant.
        reach = isqrt((radius+6)**2-36**2)
        for s in (-1, 1):
            b.box(0, 0, 30*s, 2*reach, 4, 12, ALLOY)
            if v == 2:
                b.box(0, 4, 33*s, 2*reach, 12, 4, IRON)
                b.box(0, 16, 33*s, 2*reach, 2, 6, ORANGE)
            if v == 3:
                for x in (4-reach, 0, reach-4):
                    b.box(x, 4, 34*s, 2, 14, 2, IRON)
                b.box(0, 18, 34*s, 2*reach, 2, 2, ALLOY)
            if v == 6:
                b.box(0, 4, 31*s, 2*reach, 2, 10, track.OAK)
