"""Kart seats face +Z. The pan and moulded sides sit above the five panel studs."""
from materials import CHALK, IRON, RUBBER

NAMES = ('Low shell', 'Open back', 'Belt slots', 'Reclined',
         'Twin pads', 'Headrest', 'Deep sides', 'High slot')
OXBLOOD = '461421 651824 84212B A32B31 BB393A D54F4B F07862'


def pad(b, y, z, width, height, depth, colour):
    # One light seam along the top left and a tucked edge under the cushion.
    def seam(rows, light):
        return [''.join(str(light + (j == 0 or i == 0) + (j == 0 and i < width//3)
                            - (i == width-1 or j == rows-1))
                        for i in range(width)) for j in range(rows)]

    b.box(0, y, z, width, height, depth, colour,
          up=seam(depth, 4), south=seam(height, 3))


def draw(b, v):
    assert 0 <= v < len(NAMES)
    # The rear wall is four pixels thick. Side walls meet its front at z=-10.
    half = (16, 16, 18, 16, 17, 16, 18, 17)[v]
    b.box(0, 4, 0, 20, 2, 8, IRON)
    b.box(0, 6, 1, 2*half, 4, 30, RUBBER)

    def sides(y, top, front, thickness=3):
        for sign in (-1, 1):
            b.box(sign*(half-thickness/2), y, (front-10)/2,
                  thickness, top-y, front+10, RUBBER)

    def back(y, top, width, rear=-14):
        b.box(0, y, rear+2, width, top-y, 4, RUBBER)

    if v == 0:
        sides(10, 15, 12)
        sides(15, 23, -4)
        back(10, 32, 32)
    elif v == 1:
        sides(10, 14, 7)
        for sign in (-1, 1):
            b.box(sign*13, 10, -12, 4, 12, 4, RUBBER)
        back(22, 34, 32)
        pad(b, 24, -9, 26, 8, 2, CHALK)
    elif v == 2:
        sides(10, 17, 12, 4)
        back(10, 14, 36)
        # Two vertical lap-belt openings flank the centre of the backrest.
        back(14, 25, 18)
        for sign in (-1, 1):
            b.box(sign*15, 14, -12, 6, 11, 4, RUBBER)
        back(25, 35, 36)
        pad(b, 10, 3, 26, 2, 24, OXBLOOD)
    elif v == 3:
        sides(10, 16, 10)
        sides(16, 21, -2)
        # Shift each successive section aft while keeping two pixels in contact.
        for level in range(4):
            back(10+6*level, 16+6*level, 32, -14-2*level)
    elif v == 4:
        sides(10, 17, 13, 4)
        back(10, 37, 34)
        pad(b, 10, 3, 24, 3, 24, CHALK)
        pad(b, 13, -9, 24, 21, 2, CHALK)
    elif v == 5:
        sides(10, 15, 9)
        sides(15, 26, -5)
        back(10, 32, 32)
        back(32, 43, 18, -15)
        pad(b, 34, -10, 14, 7, 2, OXBLOOD)
    elif v == 6:
        sides(10, 18, 14)
        sides(18, 28, 3)
        back(10, 28, 36)
        back(28, 34, 30, -16)
        b.box(0, 10, 14, 30, 2, 4, RUBBER)
    else:
        sides(10, 16, 11)
        sides(16, 23, -3)
        back(10, 29, 34)
        for sign in (-1, 1):
            b.box(sign*11, 29, -13, 6, 6, 4, RUBBER)
        back(35, 40, 28, -15)
