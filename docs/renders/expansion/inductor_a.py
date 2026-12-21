"""Open coils wound from one length of enamelled copper wire."""

NAMES = ('Four turns', 'Fine wire', 'Wide pitch', 'End view')


def draw(b, v, active):
    # Turns, pitch, wire gauge, outside width, clear height.
    turns, pitch, gauge, span, rise = (
        (4, 4, 2, 9, 5),
        (6, 3, 1, 9, 7),
        (3, 5, 2, 11, 7),
        (2, 4, 2, 13, 7),
    )[v]
    across = v == 3
    start = -((turns * pitch + gauge) // 2) - .5 + gauge / 2
    base = 6
    top = base + gauge + rise
    side = (span - gauge) / 2
    shine = ['5', '6', '5'] + ['4'] * (span - 4) + ['3']

    def run(u, y, r, length, cap=False):
        # u follows the axis. r spans the opening.
        if across:
            b.box(r, y, u, length, gauge, gauge, 'copper',
                  **({'up': [''.join(shine)] * gauge} if cap else {}))
        else:
            b.box(u, y, r, gauge, gauge, length, 'copper',
                  **({'up': [s * gauge for s in shine]} if cap else {}))

    def bend(u, r, step):
        # A shear keeps both ends flush against the straight bars. The front
        # and rear uprights each advance the winding by part of a turn.
        x, z = (r, u) if across else (u, r)
        band = ['4', '5'] + ['3'] * (rise - 3) + ['2']
        b.blade(x, base + gauge, z, gauge, rise, gauge, 'copper', 0,
                south=[s * gauge for s in band])
        for face in b.data['quads'][-6:]:
            shifted = []
            for x, y, z in face['corners']:
                shift = step if y == top else 0
                shifted.append([x, y, z + shift] if across else [x + shift, y, z])
            face['corners'] = shifted

    half = pitch // 2
    for i in range(turns):
        u = start + i * pitch
        bend(u, -side, half)
        run(u + half, top, 0, span, cap=True)
        bend(u + pitch, side, half - pitch)
        if i:
            run(u, base, 0, span)

    for sign, u in ((-1, start), (1, start + turns * pitch)):
        if across:
            run(u, base, sign * 5, 3)
            b.box(sign * 5, 5, (u - sign * .5) / 2, 1, 1, int(abs(u) + .5), 'steel')
            b.box(sign * 5, 4, 0, 1, 1, 1, 'steel')
        else:
            run(u, base, sign * (span - 1) / 4, (span + 1) // 2)
            b.box(u, 4, 0, gauge, base - 4, 1, 'steel')
