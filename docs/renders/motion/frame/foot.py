"""Blue BC3b pillar feet. The post seats on the shadowed square at y=10.

Flat anchor plates and a square stub
https://www.tssco.com/product/surface-mounted-base-for-square-tube/
Four corner fixings and a raised shoe
https://gezuimpex.com/products/post-base-g6
Cast shoes, two ears and side set screws
https://www.steelsupplylp.com/ornamental-iron/store/collars-bases/square-bases
"""
from materials import BLUE, ALLOY, IRON, RUBBER, CHALK

NAMES = ('Two ears', 'Gussets', 'Four bolts', 'Raised shoe',
         'Cast skirt', 'Set screw', 'Rubber pad', 'Bent tabs')


def socket(b, wall, width=8):
    # Each wall is one pixel thick. The wide version has double side walls.
    side = (width - 6) // 2
    b.box(0, 9, 0, width, 1, 8, wall, up=['0' * width] * 8)
    for s in (-1, 1):
        inside = 'south' if s < 0 else 'north'
        b.box(0, 10, 3.5*s, width, 4, 1, wall,
              up='65554443' if width == 8 else '6655554443',
              **{inside: ['3' * width, '2' * width, '1' * width, '0' * width]})
        inside = 'east' if s < 0 else 'west'
        b.box((3+side/2)*s, 10, 0, side, 4, 6, wall,
              **{inside: '333322 222211 111111 000000'})


def draw(b, v):
    sides = (-1, 1)
    if v == 0:
        # A plain shoe with a low fixing ear on either side.
        b.box(0, 4, 0, 8, 5, 8, BLUE)
        for s in sides:
            b.box(5.5*s, 4, 0, 3, 2, 4, BLUE)
            b.box(5.5*s, 6, 0, 2, 1, 2, ALLOY, up='65 43')
        socket(b, BLUE)

    elif v == 1:
        # Two narrow triangular webs stiffen the sleeve along the strip.
        b.box(0, 4, 0, 14, 1, 8, BLUE)
        b.box(0, 5, 0, 8, 4, 8, BLUE)
        for s in sides:
            for step in range(3):
                b.box((4.5+step)*s, 5, 0, 1, 6-2*step, 2, BLUE)
        socket(b, BLUE)

    elif v == 2:
        b.box(0, 4, 0, 14, 2, 8, BLUE)
        for x in sides:
            for z in sides:
                b.box(5.5*x, 6, 2.5*z, 2, 1, 2, IRON, up='64 32')
        b.box(0, 6, 0, 8, 3, 8, ALLOY)
        socket(b, ALLOY)

    elif v == 3:
        # A short metal standoff lifts the shoe clear of the deck.
        b.box(0, 4, 0, 12, 1, 8, BLUE)
        b.box(0, 5, 0, 4, 4, 4, ALLOY)
        socket(b, BLUE, 10)

    elif v == 4:
        for y, w in ((4, 14), (6, 12), (8, 10)):
            b.box(0, y, 0, w, min(2, 9-y), 8, BLUE)
        socket(b, BLUE)

    elif v == 5:
        # A transverse set screw locks the post against the opposite wall.
        b.box(0, 4, 0, 8, 5, 8, BLUE)
        socket(b, IRON, 10)
        b.box(5.5, 11, 0, 1, 2, 2, ALLOY)
        b.box(6.5, 10, 0, 1, 4, 4, ALLOY, east='6554 5113 4113 3332')

    elif v == 6:
        # The elastomer pad is sandwiched between two flat load plates.
        b.box(0, 4, 0, 12, 1, 8, BLUE)
        b.box(0, 5, 0, 10, 3, 8, RUBBER)
        b.box(0, 8, 0, 12, 1, 8, BLUE)
        socket(b, CHALK)

    else:
        # The folded flanges leave the space under the shoe open.
        for s in sides:
            b.box(5*s, 4, 0, 4, 1, 6, BLUE)
            b.box(3.5*s, 5, 0, 1, 4, 6, ALLOY)
        socket(b, BLUE)
