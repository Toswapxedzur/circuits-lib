"""Upright transformer studies. Each winding encloses one leg of the core."""

NAMES = ('Twin bobbins', 'Raised yoke', 'Parallel cores', 'Shell core')


def _bobbins(b):
    b.box(0, 4, 0, 13, 2, 5, 'iron')
    for x, tone in ((-5, 'amber'), (5, 'russet')):
        b.box(x, 6, 0, 9, 1, 9, 'black')
        b.coil(x, 7, 0, 7, 7, 7, axis='y', tone=tone)
        b.box(x, 14, 0, 9, 1, 9, 'black')
    b.box(0, 15, 0, 13, 3, 5, 'iron',
          up='4555544444443 3445544433333 3445544433333 3444443333332 2334433322222',
          south='3344433333332 2233322222221 1122211111111')


def _raised(b):
    # Unequal spools share a narrow U core. Leave the pole ends exposed.
    b.box(-1, 4, 0, 13, 2, 3, 'iron')
    for x, w, d, tone in ((-6, 5, 7, 'russet'), (4, 9, 11, 'amber')):
        b.box(x, 6, 0, w+2, 1, d+2, 'cream')
        b.coil(x, 7, 0, w, 7, d, axis='y', tone=tone)
        b.box(x, 14, 0, w+2, 1, d+2, 'cream')
        b.box(x, 15, 0, 3, 3, 3, 'iron')
    b.box(-1, 18, 0, 13, 2, 3, 'iron',
          up='4555544444443 3445544443333 2334433333332',
          south='3444433333332 2333322222221')


def _parallel(b):
    # Two separate closed loops inside the same pair of broad, bare coils.
    for z in (-3, 3):
        for y in (4, 12):
            b.box(0, y, z, 13, 3, 3, 'iron',
                  up='4555544444443 3445544433333 2334433333332',
                  south='3444433333332 2333322222221 1222211111111')
    for x, tone in ((-5, 'copper'), (5, 'amber')):
        b.coil(x, 7, 0, 9, 5, 13, axis='y', tone=tone)


def _shell(b):
    # The wide yokes return through two outside legs. Two small clamping
    # heads sit above the legs, clear of the open winding windows.
    for y in (4, 15):
        b.box(0, y, 0, 19, 2, 5, 'iron',
              up='4455555444444444443 3445555444444443333 3444555444444433333 '
                 '3344554444443333332 2233443333332222222',
              south='3344444333333333332 1122222111111111111')
    for side, tone in ((-1, 'amber'), (1, 'russet')):
        b.box(8.5*side, 6, 0, 2, 9, 5, 'iron')
        b.box(8.5*side, 17, 0, 2, 1, 3, 'steel', up='65 54 43')
        x = 3*side
        b.box(x, 6, 0, 5, 1, 11, 'black')
        b.coil(x, 7, 0, 5, 7, 9, axis='y', tone=tone)
        b.box(x, 14, 0, 5, 1, 11, 'black')


def draw(b, v, on):
    (_bobbins, _raised, _parallel, _shell)[v](b)
