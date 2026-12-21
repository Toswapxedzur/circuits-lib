"""Function generators with a tuning dial and waveform selector."""

NAMES = ('Wave keys', 'Range dial', 'Top tuner', 'Wave strip')

SINE = ('.##....', '#..#..#', '....##.')
SQUARE = ('.###...', '.#.#...', '##.####')
TRIANGLE = ('...#...', '..#.#..', '##...##')
SCALE = ('....#....', '.#.....#.', '.........', '.........', '#.......#',
         '.........', '.........', '.#.....#.', '.........')


def ink(rows, colour):
    return rows, {'#': colour}


def tuner(b, x, y, z, material, top=False):
    art = ink(['44#33', '33#32', '33#32', '33332', '22221'], 'FFF4DD')
    if top:
        b.box(x, y, z, 5, 3, 5, material, up=art)
    else:
        b.box(x, y, z, 5, 5, 3, material, south=art)


def draw(b, v, active):
    if v == 0:
        b.box(0, 4, -1, 19, 11, 9, 'white')
        b.box(4, 5, 4, 9, 9, 1, 'white', south=ink(SCALE, '243349'))
        tuner(b, 4, 7, 6, 'blue')
        for y, wave, key in ((6, SQUARE, 'iron'), (10, SINE, 'teal')):
            b.box(-5, y, 4.5, 7, 3, 2, key, south=ink(wave, 'FAFFFC'))
    elif v == 1:
        b.box(0, 4, -2, 19, 13, 9, 'cream')
        b.box(-4, 6, 3, 9, 9, 1, 'black', south=ink(SCALE, 'F2E9C9'))
        tuner(b, -4, 8, 5, 'amber')
        b.box(5, 9, 3, 7, 7, 1, 'cream',
              south=ink(SINE + ('.......',) + SQUARE, '282E3D'))
        b.box(5, 6, 3, 7, 2, 1, 'black')
        b.box(3, 6, 4, 3, 2, 1, 'red')
    elif v == 2:
        b.box(0, 4, 0, 19, 5, 11, 'teal')
        b.box(4, 9, 0, 9, 1, 9, 'teal', up=ink(SCALE, 'F7FCF3'))
        tuner(b, 4, 10, 0, 'black', top=True)
        for z, wave in ((-2, SINE), (2, TRIANGLE)):
            b.box(-5, 9, z, 7, 1, 3, 'white', up=ink(wave, '142742'))
    else:
        b.box(0, 4, -1, 19, 13, 9, 'iron')
        for x, wave in ((-6, ('.#...', '#.#.#', '...#.')),
                        (0, ('.###.', '.#.#.', '##.##')),
                        (6, ('..#..', '.#.#.', '#...#'))):
            b.box(x, 13, 4, 5, 3, 1, 'white', south=ink(wave, '202B40'))
        tuner(b, 0, 6, 5, 'amber')
        for x in (-6, 6):
            b.box(x, 7, 4.5, 3, 3, 2, 'black', south=['464', '363', '222'])
