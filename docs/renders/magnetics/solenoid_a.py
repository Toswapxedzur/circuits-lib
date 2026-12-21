"""Horizontal pull solenoids. Travel is measured at the shoulder of the tip."""
from math import cos, sin, tau

NAMES = ('Flat striker', 'Eye link', 'Clevis', 'Spring return')


def shaft(b, start, end, y, size=3):
    # The plunger disappears into the bore. A continuous reflection runs
    # along the polished metal, with one dark column under the bearing lip.
    length = int(end - start)
    def rows(bands):
        return [str(int(c)-1) + c*(length-1) for c in bands]
    b.box((start+end)/2, y, 0, length, size, size, 'steel',
          up=rows('564' if size == 3 else '45654'),
          south=rows('432' if size == 3 else '45432'))


def striker(b, on):
    # A black square bobbin on a thin shoe and a brass guide bush.
    b.box(-2.5, 4, 0, 14, 1, 7, 'iron')
    for x in (-8.5, 3.5):
        b.box(x, 5, 0, 2, 11, 9, 'black',
              south='54 43 43 43 33 33 33 33 32 22 21')
    b.coil(-2.5, 6, 0, 10, 9, 7)
    b.box(5.5, 8, 0, 2, 5, 5, 'gold')
    x = 7.5 if on else 12.5
    shaft(b, 6.5, x, 9)
    b.box(x+1, 8, 0, 2, 5, 5, 'steel', south='54 44 33 32 22')


def eye(b, on):
    # Two narrow mounting feet leave daylight under the long, slim barrel.
    for x in (-9, 3):
        b.box(x, 4, 0, 1, 2, 5, 'iron')
        b.box(x, 6, 0, 1, 7, 7, 'cream')
    b.coil(-3, 7, 0, 11, 5, 5, tone='russet')
    b.box(4, 7, 0, 1, 5, 5, 'iron')
    x = 5.5 if on else 9.5
    shaft(b, 4.5, x, 8)
    # Real through-hole for a vertical linkage pin.
    for offset in (.5, 4.5):
        b.box(x+offset, 8, 0, 1, 3, 5, 'steel')
    for z in (-2, 2):
        b.box(x+2.5, 8, z, 3, 3, 1, 'steel')


def clevis(b, on):
    # The broad stepped cheeks stand directly on the board.
    for x in (-8.5, 1.5):
        b.box(x, 4, 0, 2, 11, 11, 'iron')
        b.box(x, 15, 0, 2, 2, 9, 'iron')
    b.coil(-3.5, 6, 0, 8, 9, 9, tone='amber')
    b.box(3, 7, 0, 1, 7, 7, 'black')
    x = 4.5 if on else 9.5
    shaft(b, 3.5, x, 8, 5)
    # The fork is cut out of the plunger, with aligned transverse pin holes.
    for z in (-2, 2):
        for offset in (.5, 4.5):
            b.box(x+offset, 8, z, 1, 5, 1, 'steel')
        for y in (8, 12):
            b.box(x+2.5, y, z, 3, 1, 1, 'steel')


def spring(b, on):
    b.box(-4.5, 4, 0, 10, 2, 7, 'black')
    for x in (-9, 0):
        b.box(x, 6, 0, 1, 11, 11, 'iron')
    b.coil(-4.5, 7, 0, 8, 9, 9)
    x = 6.5 if on else 10.5
    shaft(b, .5, x, 10)
    # Preserve the number of turns as the captive spring compresses
    # between the bobbin cheek and the washer on the moving end.
    points = [(1, 14.5, -1)]
    for i in range(36):
        angle = tau*i/12
        points.append((1+(x-2)*i/35, 11.5+3*cos(angle), 3*sin(angle)))
    points.append((x, *points[-1][1:]))
    b.path(points, 'iron')
    b.box(x+.5, 8, 0, 1, 7, 7, 'steel')
    b.box(x+2.5, 9, 0, 3, 5, 5, 'black')


def draw(b, v, on):
    (striker, eye, clevis, spring)[v](b, on)
