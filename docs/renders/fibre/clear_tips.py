"""Colourless plug options E–H, from the jacket at Z=0 to the socket at Z=8."""

NAMES = ('Flat grip', 'Stepped boot', 'Side rails', 'Top key')

CLEAR = '81818161 AAAAAA50 C9C9C93A E1E1E12C F3F3F344 FCFCFC70 FFFFFF9C'


def draw(b, v, w):
    if v == 0:
        # A wide, flat moulding with a clear shoulder on either side of the tip.
        b.box(0, 9.5, 3, 7, 5, 6, CLEAR,
              up='6554443 5433333 4333333 4333333 4333333 5444443')
    elif v == 1:
        # The narrow end of the boot follows the jacket width.
        neck = max(3, w + 1)
        b.box(0, 12 - neck/2, 1, neck, neck, 2, CLEAR)
        b.box(0, 9, 3, 6, 6, 2, CLEAR, up='554443 433333')
        b.box(0, 8.5, 5, 7, 7, 2, CLEAR, up='6554443 4333333')
    elif v == 2:
        b.box(0, 9.5, 3, 5, 5, 6, CLEAR,
              up='55443 43333 43333 43333 43333 44443')
        for side in (-1, 1):
            b.box(3*side, 10.5, 3, 1, 3, 4, CLEAR, up='6 5 5 4',
                  east='5554 4333 4443', west='5554 4333 4443')
    else:
        # A single alignment key marks the upper face behind the socket.
        b.box(0, 9.5, 3, 5, 5, 6, CLEAR)
        b.box(0, 14.5, 4, 3, 1, 4, CLEAR, up='654 544 433 443')

    # A polished central facet, flush with the common square mating face.
    b.box(0, 9.5, 7, 5, 5, 2, CLEAR, up='55443 44443',
          south='65554 45432 43632 43342 44442')
