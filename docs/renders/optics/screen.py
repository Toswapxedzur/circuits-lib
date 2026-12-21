"""Double-sided matte projection screens, centred on the laser axis."""

NAMES = ('Plain matte', 'Corner ticks', 'Fine grid', 'Axis marks')

PAPER = '71879E 8EA3B7 BCCBD9 D8E4EF EDF3FA F8FAFF FFFFFF'


def draw(b, v, active):
    radius = (9, 8, 9, 7)[v]
    height = 6 if v == 0 else 7

    def shade(x, y):
        dx, dy = radius-abs(x), height-abs(y)
        if v == 1 and min(dx, dy) == 1 and max(dx, dy) <= 3:
            return '1'
        if v == 2 and (abs(x) in (2, 6) or abs(y) in (2, 6)):
            return '3'
        if v == 3 and (x == 0 and dy <= 2 or y == 0 and dx <= 2):
            return '0'
        if v == 3 and min(dx, dy) == 0:
            return '2'
        if x == radius or y == -height:
            return '4'
        return '6' if x < -2 and y > 3 else '5'

    art = [''.join(shade(x, y) for x in range(-radius, radius+1))
           for y in range(height, -height-1, -1)]
    b.box(0, 11-height, 0, 2*radius+1, 2*height+1, 1, PAPER,
          south=art, north=art, up=['6'*(2*radius+1)])
    if v == 0:
        # Narrow top and bottom rails keep the full white field unmarked.
        for y in (4, 18):
            b.box(0, y, 0, 19, 1, 3, 'black')
