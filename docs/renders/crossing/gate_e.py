"""Railway barriers with a slim post and an outboard lifting arm."""

NAMES = ('Steel mast', 'Short counterweight', 'Low iron post', 'Cast counterweight')


def draw(b, v, state):
    # A single shaft bridges the gap between the motor and the moving bar.
    if v == 0:
        x, y = -7, 12.5
        b.box(x, 4, -1, 5, 1, 5, 'iron')
        b.box(x, 5, -1, 3, 5, 3, 'steel', south='532 532 432 432 322')
        b.box(x, 10, -2, 5, 5, 5, 'iron')
        b.box(x, 12, 1, 1, 1, 1, 'steel')
        first = len(b.data['elements'])
        b.beam(4, 11, 2.5, 25, 3, 2, band=5)
        b.box(x, 12, 4, 1, 1, 1, 'iron')

    elif v == 1:
        x, y = -5.5, 13
        b.box(x, 4, -1.5, 4, 11, 4, 'steel',
              south=['4432', '4432', '3322'] + ['5322'] * 5 + ['4322'] * 3)
        b.box(x, 12, 1, 2, 2, 1, 'iron')
        first = len(b.data['elements'])
        b.box(-7.5, 11, 3, 2, 4, 3, 'iron', south='43 32 32 21')
        b.beam(5.5, 12, 2.5, 24, 2, 2, band=4, first='white')
        b.box(x, 12, 4, 2, 2, 1, 'steel', south='54 32')

    elif v == 2:
        x, y = -7.5, 11
        b.box(x, 4, -1.5, 2, 5, 4, 'iron', south='32 42 42 42 32')
        b.box(x, 9, -1.5, 4, 4, 4, 'steel')
        b.box(x, 10, 1, 2, 2, 1, 'iron')
        first = len(b.data['elements'])
        b.beam(3.5, 10, 2.5, 24, 2, 2, band=3, first='white')
        b.box(x, 10, 4, 2, 2, 1, 'iron', south='43 32')

    else:
        x, y = -5, 12.5
        b.box(x, 4, -1, 3, 7, 3, 'steel', south=['532'] * 4 + ['432'] * 3)
        b.box(x, 11, -2, 5, 3, 5, 'iron')
        b.box(x, 12, 1, 1, 1, 1, 'steel')
        first = len(b.data['elements'])
        b.box(-7.5, 10, 3, 2, 5, 3, 'black', south='43 32 32 32 21')
        b.beam(4, 11, 2.5, 21, 3, 2, band=3)
        b.box(x, 12, 4, 1, 1, 1, 'steel')

    return first, x, y
