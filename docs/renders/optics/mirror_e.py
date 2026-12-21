"""Plane mirrors E–H. All silvered plates share the same optical axis."""

NAMES = ('Pewter rim', 'Wide rails', 'Upright steel', 'Side pivots')

SILVER = '7791A9 8FAAC0 A4BCD0 BAD1E2 CFE4F2 E8F7FF FFFFFF'


def plate(b, w, h):
    # A bright window and a narrow secondary glint cross the silver diagonally.
    # Keep both reflections continuous as the aspect ratio changes.
    def silver(x, y):
        t = x + y - (w + h) // 2
        if -4 <= t <= -2:
            return '6'
        if t == 0:
            return '5'
        if t < -4:
            return '4'
        if t > 4:
            return '2' if t < 7 else '3'
        return '3' if y < h - 2 else '2'

    rows = [''.join(silver(x, y) for x in range(w)) for y in range(h)]
    b.box(0, (23 - h) // 2, 0, w, h, 1, SILVER, south=rows)


def frame(b, w, h, metal):
    bottom = (23 - h) // 2
    plate(b, w, h)
    for x in (-(w + 1) // 2, (w + 1) // 2):
        b.box(x, bottom, -0.5, 1, h, 2, metal)
    for y in (bottom - 1, bottom + h):
        b.box(0, y, -0.5, w + 2, 1, 2, metal)


def draw(b, v, active):
    if v == 0:
        b.box(0, 5, 0, 5, 1, 3, 'black')
        frame(b, 13, 9, 'iron')
    elif v == 1:
        b.box(0, 5, 0, 3, 3, 3, 'steel')
        plate(b, 19, 5)
        for y in (8, 14):
            b.box(0, y, 0, 19, 1, 3, 'black')
    elif v == 2:
        frame(b, 7, 11, 'steel')
    else:
        b.box(0, 5, 0, 15, 1, 3, 'black')
        for sign in (-1, 1):
            b.box(sign * 7, 6, 0, 1, 7, 3, 'black')
            b.box(sign * 6, 11, 0, 1, 1, 1, 'steel')
            b.box(sign * 8, 10, 0, 1, 3, 3, 'steel')
        plate(b, 11, 9)
