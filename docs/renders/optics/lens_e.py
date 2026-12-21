"""Matched glass discs E–H, with the optical centre at (0, 11.5, 0)."""

from itertools import groupby

NAMES = ('Round bezel', 'Wide cradle', 'Clipped square', 'Stem mount')

# Each column describes a concentric step, from the rim inward. Rows run
# from the equator to the top, giving the last occupied x on either side.
PROFILES = (
    ((5, 4, 2), (5, 4, 2), (5, 3, 1), (4, 2), (3, 1), (2,)),
    ((7, 5, 3), (7, 5, 3), (6, 4, 2), (5, 3), (4, 1), (2,)),
    ((5, 4, 3, 1), (5, 4, 3, 1), (5, 4, 2), (5, 3, 1), (5, 2), (4,)),
    ((4, 3, 1), (4, 3, 1), (3, 2), (3, 1), (1,)),
)

GLASS = '3888B688 69B4CB8C 6FCEF18A 92E2F888 A4EBF89F C1F2FED6 F6FFFFFE'
CLEAR = {'-': '00000000'}


def disc(b, profile, diverging):
    radius = len(profile) - 1

    def depth(x, y):
        if abs(y) > radius:
            return -1
        rings = sum(abs(x) <= edge for edge in profile[abs(y)])
        if not rings:
            return -1
        return len(profile[0]) - rings if diverging else rings - 1

    def polish(x, y):
        # A hooked reflection sits on the crown or follows the hollow lip.
        u = radius - 1 if diverging else radius - 3
        if (x, y) in ((-u, 1), (-u, 2), (1-u, 2), (1-u, 3), (2-u, 3)):
            return '6'
        rim = abs(x) == profile[abs(y)][0] or depth(x, y + (1 if y >= 0 else -1)) < 0
        if rim:
            return '5' if y > x else '1'
        if diverging:
            return '3' if depth(x, y) == 0 else ('2' if x > y else '4')
        return '4' if y > x + 1 else ('2' if x > y + 2 else '3')

    # Emit one strip for each run of equal thickness. At every step, expose
    # only texels beyond the adjacent strip, leaving a single glass surface.
    for y in range(-radius, radius + 1):
        span = profile[abs(y)][0]
        for half, run in groupby(range(-span, span + 1), lambda x: depth(x, y)):
            xs = list(run)
            zs = range(-half, half + 1)

            def side(x):
                return ([''.join('-' if abs(z) <= depth(x, y) else '1' for z in zs)], CLEAR)

            def cap(row, shade):
                return ([''.join('-' if abs(z) <= depth(x, row) else shade for x in xs)
                         for z in zs], CLEAR)

            front = ''.join(polish(x, y) for x in xs)
            b.box((xs[0] + xs[-1]) / 2, y + 11, 0, len(xs), 1, len(zs), GLASS,
                  south=[front], north=[front[::-1]], west=side(xs[0] - 1),
                  east=side(xs[-1] + 1), up=cap(y + 1, '4'), down=cap(y - 1, '0'))


def draw(b, v, active):
    disc(b, PROFILES[v], active)
    if v == 0:
        # A shallow black bezel leaves the front and rear curvatures exposed.
        for y in (5, 17):
            b.box(0, y, 0, 7, 1, 1, 'black')
        for s in (-1, 1):
            b.box(6*s, 9, 0, 1, 5, 1, 'black')
            for k in (3, 4, 5):
                for y in (11-k, 11+k):
                    b.box((8.5-k)*s, y, 0, 2, 1, 1, 'black')
    elif v == 1:
        b.box(0, 5, 0, 11, 1, 3, 'iron')
        for s in (-1, 1):
            b.box(4*s, 6, 0, 3, 1, 3, 'iron')
            b.box(5.5*s, 7, 0, 2, 1, 3, 'iron')
    elif v == 2:
        b.box(0, 5, 0, 13, 1, 3, 'blue')
        for s in (-1, 1):
            b.box(5*s, 6, 0, 1, 1, 3, 'blue')
            b.box(6*s, 6, 0, 1, 4, 3, 'blue')
    else:
        b.box(0, 5, 0, 3, 2, 3, 'steel')
        for s in (-1, 1):
            b.box(2*s, 6, 0, 1, 2, 3, 'steel')
