"""Horizontal transformer windings on four closed iron cores."""

NAMES = ('Lengthwise coils', 'Saddle core', 'Stepped core', 'Double window')


def _parallel(b):
    # Front and back yokes. Leave the ends of the windings exposed around
    # the narrow front bar, so the two bobbins still read from the side.
    for z in (-7, 7):
        b.box(0, 7, z, 15, 3, 3, 'iron',
              up='555666555444443 444554443333333 333443333222222',
              south='344443333333322 233333322222222 222222222111111')
    for x, tone in ((-5, 'amber'), (5, 'russet')):
        b.box(x, 4, 0, 7, 1, 11, 'black')
        b.coil(x, 5, 0, 7, 7, 11, axis='z', tone=tone)


def _saddle(b):
    # A split bobbin on the top limb, with daylight under the winding.
    b.box(0, 4, 0, 19, 3, 5, 'iron')
    for side in (-1, 1):
        b.box(8.5*side, 7, 0, 2, 8, 5, 'iron',
              up='66 55 54 43 33', south='43 33 33 32 32 22 22 21')
        b.box(7*side, 9, 0, 1, 10, 9, 'black')
    b.box(-1, 9, 0, 1, 10, 9, 'black')
    b.coil(-4, 10, 0, 5, 8, 7, axis='x', tone='russet')
    b.coil(3, 10, 0, 7, 8, 7, axis='x', tone='amber')


def _stepped(b):
    # Each return climbs behind the short front bobbin to the larger rear one.
    for side in (-1, 1):
        x = 8.5*side
        b.box(x, 6, 4, 2, 3, 5, 'iron')
        b.box(x, 6, 0, 2, 8, 3, 'iron')
        b.box(x, 11, -4, 2, 3, 5, 'iron')
        b.box(6.5*side, 4, 5, 2, 7, 7, 'black')
        b.box(7*side, 8, -5, 1, 9, 9, 'black')
        b.box(7*side, 4, -5, 1, 4, 5, 'iron')
    b.coil(0, 9, -5, 13, 7, 7, axis='x', tone='copper')
    b.coil(0, 5, 5, 11, 5, 5, axis='x', tone='amber')


def _window(b):
    # Two parallel return paths surround a common centre limb.
    for side in (-1, 1):
        b.box(8.5*side, 6, 0, 2, 5, 17, 'iron')
        b.box(0, 6, 7.5*side, 15, 5, 2, 'iron',
              up='455665554444433 344554443333322',
              south='444443333333332 333333332222222 333333322222222 222222222222221 222221111111111')
    b.box(0, 4, 0, 15, 1, 9, 'black')
    b.box(1, 5, 0, 1, 10, 9, 'black')
    b.coil(-3.5, 5, 0, 8, 9, 7, axis='x', tone='russet')
    b.coil(4.5, 5, 0, 6, 9, 7, axis='x', tone='amber')


def draw(b, v, on):
    (_parallel, _saddle, _stepped, _window)[v](b)
