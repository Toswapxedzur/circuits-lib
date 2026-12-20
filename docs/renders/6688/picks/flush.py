"""Kit #10. The crescent, contact and coil are silk-screened on the strip."""

INK = {
    'w': 'F8FAEF', 'c': 'C7EACA',
    '0': '0D1221', '1': '151C2C', '2': '212A3C', '3': '30394F', '4': '424F65',
}


def draw(b, v):
    if v == 0:
        # The shallow opening is entirely in the top sprite, including the
        # narrow grey reflection along its interior. The two pins sit apart.
        b.print_on_board(-7.5, 0, [
            '..www.',
            '.w....',
            'w..w..',
            'w.wwww',
            'w..w..',
            '.w....',
            '..www.',
        ], INK)
        b.print_on_board(0, -1, [
            'ccccccc',
            'c.c.c.c',
            'wc.c.cw',
        ], INK)
        b.print_on_board(-4, 0, ['w'], INK)
        b.print_on_board(8, -3, ['c.ccc', 'c.c.c', 'c.ccc'], INK)
        b.print_on_board(7, 0, ['wwwwwww'], INK)
        b.print_on_board(0, 2, [
            '..2100012..',
            '2.3444432.2',
            '..2211111..',
        ], INK)
    else:
        # A wider contact and four open turns. A single-unit bezel leaves
        # the centre stripe at board height, visible between the two lips.
        b.print_on_board(-7, 0, [
            '...ww..',
            '..w....',
            '.w..w..',
            'ww.wwww',
            '.w..w..',
            '..w....',
            '...ww..',
        ], INK)
        b.print_on_board(1, -1, [
            '.c.c.c.c.',
            'c.c.c.c.c',
            'w.c.c.c.w',
        ], INK)
        b.print_on_board(8, 0, ['wwwww'], INK)
        b.print_on_board(0, 2, ['2..11111..2'], INK)
        b.box(0, 4, 1, 7, 1, 1, 'black', up='3444432', south='1111111')
        b.box(0, 4, 3, 7, 1, 1, 'black', up='2222221', south='1111111')
        for x in (-3, 3):
            b.box(x, 4, 2, 1, 1, 1, 'black', up='2')
