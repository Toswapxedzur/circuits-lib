"""Crank arms A–H. The common crank pin seats at (8, 20, 3)."""
import rims
from materials import ALLOY, IRON
from socket_art import seat

NAMES = ('Straight arm', 'Slim arm', 'Flat plate', 'Long bar',
         'T weight', 'Broad weight', 'Solid disc', 'Four spokes')


def block(b, x0, x1, half, rear, front, material):
    """Stock centred on the shaft line, with a highlight along the top edge."""
    width = x1 - x0
    height = 2 * half
    rows = []
    for j in range(height):
        shade = 3 + (j < half) + (j == 0) - (j == height - 1)
        rows.append(str(shade + 1) + str(shade) * (width - 2) + str(shade - 1))
    b.box((x0 + x1) / 2, 20 - half, (rear + front) / 2,
          width, height, front - rear, material, south=rows, north=rows)


def draw(b, v):
    seat(b)
    if v == 0:
        block(b, 4, 12, 4, -1, 3, ALLOY)
    elif v == 1:
        block(b, 4, 6, 1, -2, 2, ALLOY)
        block(b, 6, 10, 2, -2, 3, IRON)
    elif v == 2:
        # A thin rectangular plate with the orange insert pressed through it.
        block(b, -6, -4, 4, -1, 1, IRON)
        block(b, 4, 12, 4, -1, 1, IRON)
        for y, row in ((14, '322222222222222221'), (24, '655555555555555554')):
            b.box(3, y, 0, 18, 2, 2, IRON, south=[row, row])
        block(b, 5, 11, 3, 1, 3, ALLOY)
    elif v == 3:
        block(b, -12, -4, 3, -1, 2, ALLOY)
        block(b, 4, 12, 3, -1, 2, ALLOY)
        block(b, 6, 10, 2, 2, 3, IRON)
    elif v == 4:
        block(b, -12, -8, 6, -3, 3, IRON)
        block(b, -8, -4, 2, -2, 2, ALLOY)
        block(b, 4, 11, 2, -2, 3, ALLOY)
    elif v == 5:
        block(b, -10, -4, 9, -2, 2, IRON)
        block(b, 4, 12, 4, -2, 2, IRON)
        block(b, 5, 11, 3, 2, 3, ALLOY)
    elif v in (6, 7):
        # Recess the web between the lips of the rim. The pin boss fits
        # completely inside the right flat, including on the open wheel.
        rims.ring(b, 12, 10, -2, 2, IRON, 'flange')
        if v == 6:
            rims.web(b, 10, 2, 'disc', ALLOY)
        else:
            for sign in (-1, 1):
                block(b, 7 * sign - 3, 7 * sign + 3, 2, -1, 1, ALLOY)
                b.box(0, 20 + 7 * sign - 3, 0, 4, 6, 2, ALLOY,
                      south=['5443'] * 3 + ['4332'] * 3)
        block(b, 6, 10, 2, 1, 3, IRON)
    else:
        raise ValueError(v)
