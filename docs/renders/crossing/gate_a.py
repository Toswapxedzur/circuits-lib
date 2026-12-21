"""Parking gates with a square drive cabinet and a single striped arm."""

NAMES = ('Wide bands', 'Slim arm', 'Short cabinet', 'Tall post')


def draw(b, v, state):
    # Cabinet width and depth, arm bottom and height, reach, stripe width and finish.
    width, depth, bottom, height, length, band, colour = (
        (5, 5, 12, 3, 25, 5, 'gold'),
        (6, 4, 13, 2, 24, 4, 'white'),
        (7, 5, 11, 3, 26, 3, 'amber'),
        (4, 4, 14, 2, 24, 5, 'gold'),
    )[v]
    x = -9.5 + width / 2
    y = bottom + height / 2
    # The cabinet ends at z=.5. Only the axle crosses the gap to the arm.
    b.box(x, 4, .5-depth/2, width, bottom+height-3, depth, colour)
    b.box(x, bottom, 1, height, height, 1, 'black')

    first = len(b.data['elements'])
    b.beam(-9.5+length/2, bottom, 2.5, length, height, 2,
           band=band, first='white' if v == 1 else 'red')
    hub = '544 432 221' if height == 3 else '54 32'
    b.box(x, bottom, 4, height, height, 1, 'iron', south=hub)
    return first, x, y
