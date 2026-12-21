"""Two-position panel selectors. Each grip turns with its index stripe."""
from math import sqrt

NAMES = ('Paddle', 'Pointer knob', 'Wing handle', 'Barrel dial')


def draw(b, v, active):
    width, height, depth, plate, grip = (
        (15, 3, 15, 'black', 'black'),
        (17, 2, 15, 'iron', 'cream'),
        (15, 4, 13, 'white', 'red'),
        (17, 3, 17, 'black', 'steel'),
    )[v]
    # Small marks on the stationary plate are aligned with the two detents.
    marks = [list('.' * width) for _ in range(depth)]
    r = 6 if v in (1, 3) else 5
    for side in (-1, 1):
        i, j = width // 2 + side * r, depth // 2 - r
        marks[j][i] = marks[j + 1][i - side] = 'm'
    ink = '141D32' if v == 2 else 'F6FAFF'
    b.box(0, 4, 0, width, height, depth, plate,
          up=([''.join(row) for row in marks], {'m': ink}))
    y = 4 + height
    b.box(0, y, 0, 9, 1, 9, 'steel' if v == 0 else 'black')
    y += 1

    side = 1 if active else -1
    angle = 45 * side

    def turn(offset, base, w, h, d, colour, stripe=0):
        # Positive offset runs towards the chosen end of the diagonal.
        art = {}
        if stripe:
            rows = [list('.' * w) for _ in range(d)]
            for row in rows[:stripe]:
                row[w // 2] = 'i'
            art['up'] = ([''.join(row) for row in rows],
                         {'i': 'CC3026' if colour in ('cream', 'steel') else 'FCFEFF'})
        t = offset / sqrt(2)
        b.blade(side * t, y + base, -t, w, h, d, colour, angle, **art)

    if v == 0:
        turn(0, 0, 7, 2, 7, grip)
        turn(0, 2, 3, 5, 11, grip, 5)
    elif v == 1:
        turn(0, 0, 7, 4, 7, grip, 4)
        turn(5, 0, 3, 4, 3, grip, 3)
    elif v == 2:
        turn(0, 0, 3, 5, 11, grip, 4)
        for offset in (-4.5, 4.5):
            turn(offset, 5, 3, 1, 2, grip, 2 if offset > 0 else 0)
    else:
        # Cut corners on a broad dial, leaving two unobstructed position marks.
        turn(0, 0, 11, 5, 7, grip, 4)
        for offset in (-4.5, 4.5):
            turn(offset, 0, 7, 5, 2, grip, 2 if offset > 0 else 0)
