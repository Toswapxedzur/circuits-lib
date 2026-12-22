"""Two-ended steering arms. The assembly supplies the pins at (±8, 4, 2)."""
from materials import ALLOY, IRON
from socket_art import seat

NAMES = ('T bar', 'Fork', 'Solid plate', 'Open plate',
         'Short fork', 'Square ends', 'High yoke', 'Split stem')


def draw(b, v):
    seat(b)
    # Rectangles use left, right, bottom and top edges. Paint the outline
    # of the whole piece so there are no seams where two sections meet.
    stock = []

    def pair(left, right, bottom, top):
        stock.extend([(-right, -left, bottom, top), (left, right, bottom, top)])

    if v == 0:
        stock = [(-2, 2, 6, 16), (-10, 10, 2, 6)]
    elif v == 1:
        stock = [(-10, 10, 12, 16)]
        pair(6, 10, 2, 12)
    elif v == 2:
        stock = [(-10, 10, 2, 16)]
    elif v == 3:
        stock = [(-11, 11, 13, 16), (-11, 11, 1, 7)]
        pair(8, 11, 7, 13)
    elif v == 4:
        stock = [(-3, 3, 10, 16), (-11, 11, 7, 10)]
        pair(5, 11, 1, 7)
    elif v == 5:
        stock = [(-2, 2, 5, 16), (-4, 4, 3, 5)]
        pair(4, 12, 0, 8)
    elif v == 6:
        # Two long cheeks attach directly to the sides of the socket.
        pair(4, 10, 16, 24)
        pair(6, 10, 2, 16)
    elif v == 7:
        stock = [(-11, 11, 1, 7)]
        pair(2, 5, 7, 16)
    else:
        raise ValueError(v)

    metal = IRON if v in (1, 3, 5, 7) else ALLOY
    pixels = {(x, y) for l, r, bottom, top in stock
              for y in range(bottom, top) for x in range(l, r)}

    def shade(x, y):
        light = ((x-1, y) not in pixels) + ((x, y+1) not in pixels)
        dark = ((x+1, y) not in pixels) + ((x, y-1) not in pixels)
        return str(3 + (y >= 10) + light - dark)

    for left, right, bottom, top in stock:
        rows = [''.join(shade(x, y) for x in range(left, right))
                for y in reversed(range(bottom, top))]
        b.box((left+right)/2, bottom, 0, right-left, top-bottom, 4,
              metal, south=rows, north=[row[::-1] for row in rows])
