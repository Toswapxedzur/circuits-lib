"""Two railway bents, seen along the rails.

Timber cap, piles and crossed sway braces, Alaska Railroad, figure 3
https://tile.loc.gov/storage-services/master/pnp/habshaer/ak/ak0600/ak0622/data/ak0622data.pdf#page=9
Two steel columns, cross girder and curved knees, Northwestern Elevated
https://tile.loc.gov/storage-services/master/pnp/habshaer/il/il1000/il1026/data/il1026data.pdf#page=13
"""
from materials import BLUE, ALLOY, IRON

NAMES = ('Timber trestle', 'Steel portal')
TIMBER = '53301F 704129 895334 A56940 BC8150 D39B63 E8BD82'


def timber(b):
    for z in (-24, 0, 24):
        b.box(0, 4, z, 12, 3, 10, BLUE)
    b.box(0, 7, 0, 10, 4, 56, TIMBER)
    for z in (-19, 0, 19):
        b.box(0, 11, z, 6, 30, 6, TIMBER,
              east=['322221'] * 22 + ['222221'] * 7 + ['111111'])
    b.box(0, 41, 0, 14, 5, 54, TIMBER,
          east=['4'*34+'3'*20, '3'*54, '3'*54, '2'*54, '1'*54])

    # Opposite faces let the braces pass one another and bolt to all three posts.
    for s in (-1, 1):
        for i in range(30):
            z = round(38*i/29) - 19
            # Shade each brace as one plank, avoiding stripes at the steps.
            row = '554444' if i >= 24 else '444433' if i >= 8 else '433333'
            b.box(4*s, 11+i, z*s, 2, 1, 6, TIMBER, east=row, west=row,
                  south='33', north='33', up=['44'] * 6)
        for y, z in ((12, -18), (25, 0), (38, 18)):
            b.box(5.5*s, y, z*s, 1, 2, 2, IRON, east='54 32', west='54 32')


def steel(b):
    # A recessed web between the two flanges continues over both uprights.
    b.box(0, 37, 0, 12, 2, 56, ALLOY)
    b.box(0, 39, 0, 4, 5, 56, IRON)
    b.box(0, 44, 0, 14, 2, 56, ALLOY)
    for s in (-1, 1):
        b.box(0, 4, 24*s, 14, 4, 12, BLUE)
        b.box(0, 8, 24*s, 4, 29, 4, IRON)
        for z in (21, 27):
            b.box(0, 8, z*s, 10, 29, 2, ALLOY)
            for x in (-4, 4):
                b.box(x, 39, z*s, 4, 5, 2, ALLOY)

        # The knee curves from the inner flange up to the girder soffit.
        for offset, height in enumerate((12, 12, 8, 6, 5, 4, 3, 3, 2, 2, 2, 2)):
            b.box(0, 37-height, (19.5-offset)*s, 6, height, 1, ALLOY)


def draw(b, v):
    (timber, steel)[v](b)
