"""Small fittings for 6688. All dimensions include the loose-part display lift."""
PARTS = {
    'adapters': ('Fiber adapters', 'loose', 11),
    'cover': ('Battery cover', 'loose', 11),
    'snap': ('Snap #1', 'loose', 11),
}

# BC3b wire, inlay and tray colours.
AZURE = '104DA0 1064C7 1176D9 1988EB 2498F4 36A9FF 69C5FF'
BAND = '929FB6 A9B8CC BFC6D7 DBE0ED DBE0ED F3F5FA F3F5FA'
TRAY = '941124 B51320 C51A1D D8201D E72D25 F13F30 FF6044'
SMOKE = '0A0D16 151B2A 252C3B 354057 52617A 8091A8 A7BDD5'
CLEAR = '496284BD 6484A89A 84AECA75 B1D6EB64 C8EDFE70 E1F8FFAC F9FEFFF0'


def snap(b, v):
    # The socket seat is drawn directly into the underside, under a metal lip.
    for s in (-1, 1):
        b.box(2*s, 4, 0, 1, 1, 5, 'steel')
        b.box(0, 4, 2*s, 3, 1, 1, 'steel')

    def layer(y, h, spans, mat):
        # A span is a centre strip followed by matching strips on each side.
        edge = spans[0][1] / 2
        for i, (w, d) in enumerate(spans):
            for side in ((0,) if i == 0 else (-1, 1)):
                centre = side * (edge + d/2)
                faces = {}
                if i == 0 and y == 5:
                    pad = '1'*((w-3)//2)
                    seat = [pad + r + pad for r in ('aaa','aab','bbb')]
                    border = ['1'*w] * ((d-3)//2)
                    faces['down'] = (border + seat + border, dict(a='273144', b='404D64'))
                if y == 8:
                    start = int(4.5 + centre - d/2)
                    faces['up'] = [r[(9-w)//2:(9+w)//2] for r in paint[start:start+d]]
                if mat == BAND:
                    faces['south'] = ['5' * (w//2) + '4' * (w-w//2), '3' * w]
                    faces['east'] = ['4'*d, '2'*d]
                b.box(0, y, centre, w, h, d, mat, **faces)
            if i:
                edge += d

    # Square wire end, clipped disc, raised cap and four projecting grips.
    square = [(9, 9)]
    disc = [(9, 5), (7, 1), (5, 1)]
    crown = [(7, 5), (5, 1)]
    grips = [(9, 5), (5, 2)]
    profiles = [(square, square, square), (disc, disc, disc),
                (disc, [(9, 7), (7, 1)], crown), (grips, [(7, 7)], grips)]
    paint = [
        '455555443 544444444 433333344 433333333 332222233 332222234 443333344 554333455 433344554',
        '006665500 055444440 544333334 543222234 432222223 432222223 433222233 044333320 003333200',
        '000000000 005555400 054444430 053222430 043222330 043222330 043333320 003332200 000000000',
        '005555400 004444300 554333344 443222233 433222233 433222233 333333322 003333200 003322200',
    ][v].split()
    bottom, band, top = profiles[v]
    layer(5, 1, bottom, AZURE)
    layer(6, 2, band, BAND)
    layer(8, 1, top, AZURE)
    b.stud(0, 9, 0)


def cover(b, v):
    # Inside space clears the 17 x 14 cell tray and leaves the end studs free.
    # Open bottom, folded thin walls. The front centre can be cut for a latch.
    def skirt(h, opening=0):
        for s in (-1, 1):
            b.box(9.5*s, 4, 0, 0, h, 15, TRAY)
        b.box(0, 4, -7.5, 19, h, 0, TRAY)
        if opening:
            span = (19-opening)//2
            for s in (-1, 1):
                b.box(s*(19-span)/2, 4, 7.5, span, h, 0, TRAY)
        else:
            b.box(0, 4, 7.5, 19, h, 0, TRAY)

    if v == 0:
        # Smooth moulding with a fine projecting lip and a soft corner light.
        skirt(5)
        top = ['666655555555444444433', '555555444444444444433',
               '555554444444444444433', '555444444444444444433']
        top += ['544444444444444444433']*9
        top += ['444444444444444444433']*2 + ['444444444433333333333', '333333333333333333332']
        b.box(0, 9, 0, 21, 1, 17, TRAY, up=top)
    elif v == 1:
        # Twin raised domes follow the AA cells, with a recessed spine.
        skirt(4)
        b.box(0, 8, 0, 19, 1, 15, TRAY)
        for s in (-1, 1):
            b.box(0, 9, 4*s, 17, 1, 5, TRAY)
            b.box(0, 10, 4*s, 15, 1, 3, TRAY)
    elif v == 2:
        # Sliding cover with two edge runners and three raised thumb ribs.
        skirt(4, 7)
        b.box(0, 6, 7.5, 7, 2, 0, TRAY)
        b.box(0, 8, 0, 19, 1, 15, TRAY)
        for s in (-1, 1):
            b.box(0, 9, s*6.5, 19, 1, 2, TRAY)
        for x in (-7, -5, -3):
            b.box(x, 9, 0, 1, 1, 7, TRAY)
    else:
        # Hinged lid with knuckles, thumb catch and gripping lip.
        skirt(4, 5)
        b.box(0, 8, 0, 19, 1, 15, TRAY)
        b.box(0, 9, 0, 15, 1, 11, TRAY)
        for x in (-6, 6):
            b.box(x, 7, -8.5, 5, 3, 2, TRAY)
        b.box(0, 5, 8, 5, 4, 1, TRAY)
        b.box(0, 5, 9, 7, 1, 1, TRAY)


def adapters(b, v):
    # A matching pair. Sheet walls keep the clear fitting hollow and let
    # the bore show through. A solid shoulder separates the two diameters.
    for x, m in [(-7, SMOKE), (7, CLEAR)]:
        def tube(z, length, size, slot=0):
            y = 9 - size//2
            for s in (-1, 1):
                b.box(x+s*size/2, y, z, 0, size, length, m)
            b.box(x, y, z, size, 0, length, m)
            if slot:
                w = (size-slot)//2
                for s in (-1, 1):
                    b.box(x+s*(w+slot)/2, y+size, z, w, 0, length, m)
            else:
                row = '65' + '4'*(size-3) + '3'
                b.box(x, y+size, z, size, 0, length, m, up=[row]*length)

        if v == 0:
            # Straight sleeve and the smaller cable stem.
            tube(-6, 11, 5)
            b.box(x, 5, 0, 9, 9, 1, m)
            tube(6, 11, 9)
        elif v == 1:
            # Bell mouth with external stop flange and a tapered heel.
            tube(-7, 9, 5)
            b.box(x, 6, -1.5, 7, 7, 2, m)
            tube(4, 9, 9)
            tube(10, 3, 11)
            # Annular step, open through to the socket.
            for s in (-1, 1):
                b.box(x+s*5, 4, 8.5, 1, 11, 0, m)
                b.box(x, 9+s*5, 8.5, 9, 1, 0, m)
                b.box(x+s*4, 5, -.5, 1, 9, 0, m)
                b.box(x, 9+s*4, -.5, 7, 1, 0, m)
        elif v == 2:
            # Upright socket with clipped corners and a hollow receiving neck.
            b.box(x, 4, 0, 11, 9, 7, m)
            for s in (-1, 1):
                b.box(x, 4, 4.5*s, 7, 9, 2, m)
            b.box(x, 13, 0, 7, 2, 7, m)
            for s in (-1, 1):
                b.box(x+2*s, 15, 0, 1, 9, 5, m)
                b.box(x, 15, 2*s, 3, 9, 1, m)
        else:
            # Split spring jaws with a slot and paired ribs on the stem.
            tube(-7, 11, 5)
            for z in (-10, -7):
                for s in (-1, 1):
                    b.box(x+s*3, 6, z, 1, 7, 1, m)
                    b.box(x, 9+3*s, z, 5, 1, 1, m)
            b.box(x, 5, 0, 9, 9, 3, m)
            tube(7, 11, 9, slot=3)


def draw(b, key, v):
    {'adapters': adapters, 'cover': cover, 'snap': snap}[key](b, v)
