"""Spur gear webs E–H. The drive seat and tooth ring are shared by the set."""
from itertools import groupby

from materials import ALLOY, IRON

BRASS = '774023 9B5823 BF7D2C E3A743 F6C861 FFE49B FFF9D6'
IVORY = '837567 AE9D88 C8BBA3 DED2BA EFE6CC FFF5D9 FFFDEE'
NAMES = ('Six spokes', 'Eight holes', 'Five spokes', 'Moulded ribs')
MATERIALS = (IRON, ALLOY, BRASS, IVORY)


def thickness(i, j, v):
    # Fold cell indices about the centre seam. Clip at the inner octagon
    # only when the entire pixel lies beyond it, as in rims.web.
    x, y = max(i, -1 - i), max(j, -1 - j)
    a, t = max(x, y), min(x, y)
    if a < 4 or a >= 8 or x + y >= 12:
        return 0
    if v == 0:
        # Two vertical arms and four stepped arms at about 30 degrees.
        return 3 if x == 0 or (x >= 4 and x // 2 <= y < x // 2 + 2) else 0
    if v == 1:
        return 0 if a in (5, 6) and t in (1, 2) else 1
    if v == 2:
        # One upright, two shallow arms and two steeper lower legs.
        if j >= 0:
            return 3 if x == 0 or (x >= 4 and x // 3 <= y < x // 3 + 2) else 0
        return 3 if y >= 4 and min(4, y - 2) <= x <= y else 0
    # Mould the ribs on both faces of the thin recessed web.
    return 3 if t == 0 or a - t <= 1 else 1


def draw(b, v):
    def strips(j):
        for depth, run in groupby(range(-8, 8), lambda i: thickness(i, j, v)):
            if depth:
                xs = list(run)
                yield xs[0], xs[-1] + 1, depth

    def tone(i, j, depth):
        light = 3 + (j > i) + (j - i >= 7) - (i - j >= 6)
        if depth == 3:
            if not thickness(i - 1, j, v) or not thickness(i, j + 1, v):
                light += 1
        elif v == 3:
            light -= 2
        elif not thickness(i, j - 1, v):
            light -= 1
        return str(light)

    for spans, rows in groupby(range(-8, 8), lambda j: tuple(strips(j))):
        ys = list(rows)
        for left, right, depth in spans:
            art = [''.join(tone(i, j, depth) for i in range(left, right)) for j in reversed(ys)]
            b.box((left + right) / 2, 20 + ys[0], 0, right - left, len(ys), depth,
                  MATERIALS[v], south=art, north=[row[::-1] for row in art])
