"""Blackened aperture plates. The gaps are through cuts in one-pixel stock."""

NAMES = ('Single slit', 'Three slits', 'Pinhole', 'Adjustable gap')

SLATE = '101523 182033 364960 596F89 718AA3 88A0B8 AEBFD1'


def draw(b, v, active):
    if v == 3:
        # Opposed blades slide on the exposed steel track. Raised finger grips
        # are outboard so neither obscures the opening when seen obliquely.
        b.box(0, 4, 0, 17, 2, 3, 'steel', south=['33344444555544443', '1'*17])
        for side in (-1, 1):
            b.box(side*5, 6, 0, 7, 11, 1, SLATE,
                  south=['4444443'] + ['3333332']*9 + ['2222221'])
            b.box(side*6, 9, 1, 3, 5, 1, 'black',
                  south=['545'] + ['313']*3 + ['212'])
        return

    # Paint in plate coordinates so no seams show at the ends of a slit.
    radius = (7, 8, 6)[v]
    half_height = (5, 4, 0)[v]
    holes = (-4, 0, 4) if v == 1 else (0,)

    def shade(x, y):
        if v == 2 and abs(x) + abs(y) <= 3 and max(abs(x), abs(y)) <= 2:
            # Bright machined bevel surrounding the tiny bore.
            return '2' if max(abs(x), abs(y)) == 1 else '6' if x-y < 0 else '5'
        if y == 7 or x == -radius:
            return '5' if x < -2 and y > 3 else '4'
        if y == -7 or x == radius:
            return '2'
        if abs(y) <= half_height and x+1 in holes:
            return '1'
        return '3'

    def panel(left, right, bottom, top):
        # All bounds inclusive, measured from the centre texel at y=11.5.
        art = [''.join(shade(x, y) for x in range(left, right+1))
               for y in range(top, bottom-1, -1)]
        b.box((left+right)/2, 11+bottom, 0, right-left+1, top-bottom+1, 1,
              SLATE, south=art, north=art, up=['5'*(right-left+1)])

    panel(-radius, radius, -7, -half_height-1)
    panel(-radius, radius, half_height+1, 7)
    left = -radius
    for hole in holes:
        panel(left, hole-1, -half_height, half_height)
        left = hole+1
    panel(left, radius, -half_height, half_height)
