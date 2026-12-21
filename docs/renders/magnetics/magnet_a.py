"""Fixed, straight-core electromagnets. The iron stays put under power."""

NAMES = ('Square bar', 'Upright post', 'Broad blade', 'Flared shoes')


def _traces(b, stop):
    for side in (-1, 1):
        b.print_on_board(side * (10 + stop) / 2, 0, ['w' * (11 - stop)], {'w': 'F8FAEF'})


def draw(b, v, on):
    if v == 0:
        # The two black bobbin cheeks also stand the winding off the strip.
        _traces(b, 5)
        b.coil(0, 5, 0, 9, 7, 7, axis='x')
        for side in (-1, 1):
            b.box(side * 5, 4, 0, 1, 9, 9, 'black')
            b.box(side * 7.5, 6, 0, 4, 5, 5, 'steel',
                  up='6654 5544 5444 5443 4333',
                  south='4433 4333 3332 3322 2221',
                  east='43332 33322 33222 32222 22211')
    elif v == 1:
        # Vertical winding on a porcelain bobbin with the iron cut square.
        _traces(b, 5)
        b.box(0, 4, 0, 11, 1, 9, 'black')
        b.box(0, 5, 0, 7, 1, 7, 'iron')
        b.box(0, 6, 0, 9, 1, 9, 'cream')
        b.coil(0, 7, 0, 7, 8, 7, axis='y', tone='amber')
        b.box(0, 15, 0, 9, 1, 9, 'cream')
        b.box(0, 16, 0, 5, 3, 5, 'steel',
              up='66654 45554 45544 55444 44333',
              south='44433 43332 33322')
    elif v == 2:
        # A wide flat section of iron through a short, transverse winding.
        _traces(b, 8)
        b.box(0, 4, 0, 17, 1, 7, 'black')
        b.coil(0, 5, 0, 17, 8, 7, axis='z', tone='russet')
        for side in (-1, 1):
            b.box(0, 7, side * 5, 13, 4, 3, 'steel',
                  up='6666555544443 4455554444433 3444433333332',
                  south='4444555444333 3344554433332 3344443333322 2333332222221')
    elif v == 3:
        # Tall end plates spread the field across the full depth of the strip.
        _traces(b, 4)
        b.box(0, 4, 0, 9, 2, 5, 'black')
        b.coil(0, 6, 0, 11, 5, 7, axis='x', tone='amber')
        for side in (-1, 1):
            b.box(side * 6.5, 7, 0, 2, 3, 5, 'iron')
            # Insulating soles keep the iron off the winding's feed traces.
            b.box(side * 8.5, 4, 0, 2, 1, 9, 'black')
            b.box(side * 8.5, 5, 0, 2, 8, 9, 'steel',
                  up='66 65 55 54 44 44 43 43 33',
                  south='54 44 43 43 33 33 32 22',
                  east='444433333 344443333 344433332 344333332 333333322 '
                       '333333222 332222222 222222211')
    else:
        raise ValueError(v)
