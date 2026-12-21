"""Upward-facing gongs with a side hammer sliding in the base."""
NAMES = ('Brass dome', 'Chrome on red', 'Tall brass cup', 'Low silver gong')


def _tier(b, x, y, size, height, metal):
    """One course of the dome, with a single pixel clipped off each corner."""
    # Keep the same reflected band across the three pieces of the top.
    top = []
    for j in range(size):
        row = ''
        for i in range(size):
            t = i + j // 2
            row += ('6' if t == size // 2 and j < size // 2 else
                    '5' if size // 3 <= t <= size // 2 + 1 else
                    '3' if i == size - 1 or j == size - 1 else '4')
        top.append(row)
    b.box(x, y, 0, size, height, size - 2, metal, up=top[1:-1])
    edge = (size - 1) // 2
    for z in (-edge, edge):
        face = [''.join('5' if i in (1, 2) else '3' if i < size - 4 else '2'
                        for i in range(size - 2))] * height
        b.box(x, y, z, size - 2, height, 1, metal,
              up=[top[z + edge][1:-1]], south=face)


def draw(b, v, state):
    # Hammer side, gong diameter, clearance, case height, dome profile.
    side, diameter, travel, height, profile = (
        (1, 11, 3, 2, (2, 2, 1)),
        (-1, 11, 3, 3, (3, 1, 1)),
        (1, 9, 3, 2, (2, 3, 2)),
        (1, 11, 2, 2, (2, 1)),
    )[v]
    metal = 'gold' if v % 2 == 0 else 'steel'
    case = ('black', 'red', 'red', 'iron')[v]
    x = -3 * side
    rim = 4 + height + 2
    b.box(0, 4, 0, 17, height, 7 if v != 2 else 5, case)
    b.box(x, rim - 2, 0, 3, 2, 3, 'iron')
    y = rim
    for i, h in enumerate(profile):
        _tier(b, x, y, diameter - 2*i, h, metal)
        y += h
    b.box(x, y, 0, 3, 1, 3, 'iron', up='555 222 344')

    # At full travel the inside face of the hammer meets the gong's lip.
    hammer = x + side * ((diameter + 3) // 2 + (0 if state else travel))
    b.box(hammer, rim - 2, 0, 1, 2, 1, 'steel')
    b.box(hammer, rim, 0, 3, 3, 3, ('steel', 'gold', 'steel', 'gold')[v])
