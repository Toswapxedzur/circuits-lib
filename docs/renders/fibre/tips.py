"""Square cable plugs, drawn from the jacket towards the socket (+Z)."""

NAMES = ('Frosted sleeve', 'Ivory grip')

FROST = '448BA5ED 61A5BADB 85C6D7BB AAE2EBAD C6F2F7BB E5FBFFDF F7FFFFF0'
IVORY = '958571 B4A48A D8C7A7 EADBBF F9EED4 FFF8E6 FFFFF7'
LENS = {'a': '228DB2', 'b': '55DDF5', 'c': '9CF4FF', 'd': 'EDFFFF'}


def draw(b, v, w):
    if v == 0:
        # A short crimp sized to the jacket, visible through the frosted sleeve.
        neck = max(3, w + 1)
        b.box(0, 12 - neck/2, 1, neck, neck, 2, 'white')
        b.box(0, 9, 4, 6, 6, 4, FROST,
              up='655554 544443 544443 433332',
              east='4433 3222 4333 4333 2221 1111',
              west='5544 4333 5444 5444 3332 2221')
    else:
        # Two square lips leave a finger recess for pulling the plug free.
        b.box(0, 8.5, .5, 7, 7, 1, IVORY, up='5554443')
        b.box(0, 9.5, 2.5, 5, 5, 3, IVORY, up='43332 54443 43332')
        b.box(0, 8.5, 5, 7, 7, 2, IVORY, up='5555443 4444433')

    # Paint the polished core directly on the ferrule to keep the face flush.
    b.box(0, 9.5, 7, 5, 5, 2, 'steel', up='65543 54443',
          south=('65543 5ccb3 4cdb2 3bba2 32221', LENS))
