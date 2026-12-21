"""Small DC pumps with open hose connections."""

NAMES = ('Axial inlet', 'Upright', 'Inline', 'Twin neck')


def spout(b, x, y, z, length, material, side=0):
    """Four walls around a two-pixel bore. The base touches the pump head."""
    if side:
        center = x + side*length/2
        for edge in (-2, 1):
            b.box(center, y+edge, z, length, 1, 4, material)
        for edge in (-1.5, 1.5):
            b.box(center, y-1, z+edge, length, 2, 1, material)
    else:
        for edge in (-1.5, 1.5):
            b.box(x+edge, y, z, 1, length, 4, material)
            b.box(x, y, z+edge, 2, length, 1, material)


def draw(b, v, active):
    if v == 0:
        # A can motor drives the impeller directly behind the inlet.
        b.box(-4.5, 4, 0, 10, 2, 7, 'black')
        b.box(-8.5, 6, 0, 2, 7, 7, 'black')
        b.box(-3.5, 6, 0, 8, 7, 7, 'steel',
              up=[c*8 for c in '4556543'], south=[c*8 for c in '4554332'])
        b.box(3, 5, 0, 5, 9, 9, 'teal')
        spout(b, 5.5, 10, -.5, 4, 'teal', 1)
        spout(b, 3.5, 14, 1.5, 4, 'teal')
    elif v == 1:
        b.box(0, 4, 0, 7, 2, 7, 'black')
        b.box(0, 6, 0, 7, 7, 7, 'steel')
        b.box(0, 13, 0, 9, 4, 9, 'blue')
        spout(b, -.5, 17, -.5, 4, 'white')
        spout(b, 4.5, 15, 1.5, 5, 'white', 1)
    elif v == 2:
        # Opposite hose ports below a short vertical drive.
        b.box(0, 4, 0, 11, 6, 7, 'white')
        for sign in (-1, 1):
            spout(b, sign*5.5, 7, .5, 4, 'teal', sign)
        b.box(0, 10, 0, 7, 1, 7, 'black')
        b.box(0, 11, 0, 7, 6, 7, 'teal')
        b.box(0, 17, 0, 7, 1, 7, 'black')
    else:
        b.box(0, 4, 0, 9, 1, 7, 'black')
        b.box(0, 5, 0, 9, 7, 7, 'steel')
        b.box(0, 12, 0, 13, 3, 7, 'teal')
        for x in (-3.5, 3.5):
            spout(b, x, 15, -.5, 5, 'white')
