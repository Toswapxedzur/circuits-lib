"""Upright ray-box lenses. The top of each block shows its optical section."""

from itertools import groupby


NAMES = ('Classic block', 'Tall block', 'Wide and thin', 'Flat back')

# Thickness at each x from the optical axis to the edge. Invert the relief
# for the diverging partner, keeping the aperture, mount and height fixed.
PROFILES = (
    (9, 9, 9, 9, 7, 7, 5, 5, 3),
    (9, 9, 9, 7, 7, 5, 3),
    (7, 7, 7, 7, 5, 5, 5, 3, 1),
    (6, 6, 6, 5, 5, 4, 3, 2),
)
GLASS = '3988A8A8 58B2D27C 83D5EA63 A5E6F574 82D8EBD4 B9F2FBD7 F5FFFFF5'


def draw(b, v, active):
    profile = PROFILES[v]
    radius = len(profile) - 1
    height = (11, 13, 9, 11)[v]
    bottom = (23 - height) // 2
    if bottom > 5:
        b.box(0, 5, 0, (13, 0, 15, 11)[v], bottom - 5, 3, 'iron')

    def section(x):
        if abs(x) > radius:
            return range(0)
        depth = profile[abs(x)]
        if active:
            depth = profile[0] + profile[-1] - depth
        # The plano pair has a common plane at z=-1.5.
        back = -1 if v == 3 else -(depth // 2)
        return range(back, back + depth)

    for span, columns in groupby(range(-radius, radius + 1), section):
        xs = list(columns)
        left, right = xs[0], xs[-1]
        w, d = len(xs), len(span)

        def front(x, row):
            # A single reflection follows the lip and turns down at the left.
            if row == 0:
                return '6' if x <= 1 else '5'
            if x == -radius // 2 and row < height // 2:
                return '6' if row <= 2 else '5'
            if row == height - 1:
                return '0'
            return '3' if row < height // 3 else '2'

        def side(neighbour, east):
            # Mask the shared area even on partially covered step faces.
            overlap = section(neighbour)
            order = span if east else span[::-1]
            body = ''.join('-' if z in overlap else '1' for z in order)
            lip = ''.join('-' if z in overlap else
                          '6' if z > 0 and neighbour <= 1 else '5' for z in order)
            return ([lip] + [body] * (height - 1), {'-': '00000000'})

        b.box((left + right) / 2, bottom, (span[0] + span[-1]) / 2,
              w, height, d, GLASS,
              up=['5' * w] + ['4' * w] * (d - 1),
              down=['1' * w] * d,
              south=[''.join(front(x, row) for x in xs) for row in range(height)],
              north=['4' * w] + ['2' * w] * (height - 2) + ['0' * w],
              east=side(right + 1, True), west=side(left - 1, False))
