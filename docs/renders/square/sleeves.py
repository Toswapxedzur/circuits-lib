"""Four flush finishes for the square tube. The caller fits the glass."""

NAMES = ('Matte black', 'Silver barrel', 'Gunmetal band', 'Nickel rims')

# Body, end trim, number of texels occupied by each end trim.
FINISHES = (
    ('black', 'black', 0),
    ('steel', 'black', 2),
    ('iron', 'iron', 0),
    ('black', 'steel', 1),
)


# Tube H. The five-pixel badge and the two existing rim marks share one ink.
POWER = {
    -3: ('E52C38', 'FF5960'),
    -2: ('F07416', 'FF9B40'),
    -1: ('EFBF12', 'FFDF54'),
     0: ('7E8DA1', 'A9B6C5'),
     1: ('00AB9B', '20D9C6'),
     2: ('2366D9', '258BEF'),
     3: ('8B44D6', 'AB72F4'),
}


def draw(b, i, w, d, concave, axis, *, power=None):
    body, trim, lip = FINISHES[i]
    # The trim and the dark inner lining share the outer wall sprites.
    colours = {'o': '151C2C'}
    if lip:
        shades = ('536582 758AA5 9EB1C7 B7CFE0 D6E6F4 F6FDFF' if trim == 'steel'
                  else '151C2C 212A3C 30394F 424F65 5E708A 8696A9')
        colours.update(zip('BCDEFG', shades.split()))
    rim = 'ABCDEFG' if lip else '0123456'
    size = w + 2
    bottom = axis - size / 2
    ink = {'+': 'FFFFFF', 'c': 'DA372F' if concave else '2366D9',
           'h': 'F65537' if concave else '258BEF'}
    if power is not None:
        assert i == 3 and power in POWER
        ink['c'], ink['h'] = POWER[power]
    cx, cz = (size - 1) // 2, (d - 1) // 2
    if i == 3:
        cz = d - 4

    # Print directly on the shell. Only the gunmetal version uses the full
    # width of the top face for the coloured band.
    def top(x, z):
        dx, dz = abs(x - cx), abs(z - cz)
        if power == 0:
            if max(dx, dz) == 1:
                return '+'
        elif (dz == 0 and dx <= 1) or (not concave and dx == 0 and dz == 1):
            return '+'
        if dz <= 2 and (dx <= 2 or i == 2):
            return 'h' if z == cz - 2 else 'c'
        edge = min(z, d - 1 - z) < lip
        metal = (trim if edge else body) == 'steel'
        shades = rim if edge else '0123456'
        if x == 0 or (z == 0 and x < size // 2):
            return shades[6 if metal else 5]
        if x == size - 1 or z == d - 1:
            return shades[3]
        return shades[5 if metal and x <= 2 else 4]

    # Each wall is continuous along the optical axis. The same trim wraps
    # around the corners and the bore stays dark behind the two panes.
    def outside(shades):
        rows = []
        for shade in shades:
            end = rim[int(shade)] * lip
            rows.append(end + shade * (d - 2 * lip) + end)
        return rows, colours

    def ends(width, height, shade):
        line = rim[shade] * width
        # The upper lip remains visible when the top marking tilts away.
        if width == size and shade == 4:
            start = (width - 3) // 2
            line = line[:start] + 'hcc' + line[start + 3:]
        face = ([line] * height, dict(colours, **ink))
        return dict(north=face, south=face)

    ceiling = (['o' * size] * d, colours)
    roof = [''.join(top(x, z) for x in range(size)) for z in range(d)]
    b.box(0, bottom + w + 1, 0, size, 1, d, body,
          up=(roof, dict(colours, **ink)), down=ceiling,
          east=outside('3'), west=outside('4'), **ends(size, 1, 4))
    b.box(0, bottom, 0, size, 1, d, body,
          up=ceiling, east=outside('1'), west=outside('2'), **ends(size, 1, 2))
    inside = (['o' * d] * w, colours)
    side = (w + 1) / 2
    b.box(-side, bottom + 1, 0, 1, w, d, body, east=inside,
          west=outside('4' + '3' * (w - 1)), **ends(1, w, 4))
    b.box(side, bottom + 1, 0, 1, w, d, body, west=inside,
          east=outside('3' + '2' * (w - 1)), **ends(1, w, 3))
