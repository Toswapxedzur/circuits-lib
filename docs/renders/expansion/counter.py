"""Mechanical counters with separate shaded number drums."""

NAMES = ('Push reset', 'Top window', 'Side reset', 'Roller bank')

DIGITS = {
    '0': ('###', '#.#', '#.#', '#.#', '###'),
    '2': ('###', '..#', '###', '#..', '###'),
    '3': ('###', '..#', '###', '..#', '###'),
}
DARK = '101527 172034 243148 303C51 3B485F 65718A FFF9DF'
UNITS = '6F1E24 8E2026 AE262A CE342F E34232 FE6850 FFFCEF'


def drums(b, centre, y, z, number, stock, *, top=False, red=False):
    # Dark edges and a single horizontal highlight follow the drum curvature.
    for i, digit in enumerate(number):
        x = centre + 4 * i - 2 * (len(number) - 1)
        shade = UNITS if red and i == len(number) - 1 else stock
        rows = ['111'] + [row.replace('#', '6').replace('.', tone)
                          for row, tone in zip(DIGITS[digit], '34532')] + ['000']
        if top:
            b.box(x, y, z, 3, 1, 7, shade, up=rows)
        else:
            b.box(x, y, z, 3, 7, 1, shade, south=rows)


def draw(b, v, active):
    if v == 0:
        b.box(0, 4, -3, 19, 11, 9, 'iron')
        b.box(0, 5, 2, 17, 9, 1, 'black')
        drums(b, 0, 6, 3, '0023', DARK, red=True)
        b.box(5, 15, -3, 5, 2, 3, 'red')
    elif v == 1:
        b.box(0, 4, -3, 19, 5, 13, 'cream')
        b.box(0, 9, -4, 17, 1, 9, 'black')
        drums(b, 0, 10, -4, '0023', DARK)
        b.box(0, 9, 2.5, 7, 1, 2, 'red')
    elif v == 2:
        b.box(0, 4, -4, 19, 11, 9, 'teal')
        b.box(-2, 5, 1, 13, 9, 1, 'black')
        drums(b, -2, 6, 2, '023', DARK)
        b.box(7, 8, 2, 3, 3, 3, 'cream')
    else:
        b.box(0, 4, -3, 17, 2, 11, 'iron')
        b.box(0, 6, -4, 17, 9, 7, 'black')
        drums(b, 0, 7, 0, '0023', DARK, red=True)
        for x in (-8, 8):
            b.box(x, 6, .5, 1, 9, 2, 'steel')
